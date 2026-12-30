import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SOLARPULSE_NO_LISTEN='1';
const {app,pool,query}=await import('./index.js');

test('MySQL-backed SolarPulse API workflows',async t=>{
  await query('SELECT 1');
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}/api`;
  const request=async(path,{method='GET',token,body,query:params}={})=>{
    const url=new URL(base+path);if(params)for(const[k,v]of Object.entries(params))if(v!==undefined)url.searchParams.set(k,String(v));
    const response=await fetch(url,{method,headers:{...(token?{Authorization:`Bearer ${token}`}:{ }),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
    const data=response.status===204?null:await response.json();return{status:response.status,data};
  };
  let plantId,inverterId,adminToken,managerToken,adminTicketId,managerTicketId;
  try{
    const health=await request('/health');assert.equal(health.status,200);assert.equal(health.data.ok,true);
    assert.equal((await request('/auth/login',{method:'POST',body:{email:'admin@sungrid.demo',password:'wrong-password'}})).status,401);
    const adminLogin=await request('/auth/login',{method:'POST',body:{email:'admin@sungrid.demo',password:'SunGridDemo!26'}});
    assert.equal(adminLogin.status,200);adminToken=adminLogin.data.token;
    const managerLogin=await request('/auth/login',{method:'POST',body:{email:'manager@sungrid.demo',password:'AssetDemo!26'}});
    assert.equal(managerLogin.status,200);managerToken=managerLogin.data.token;assert.equal((await request('/users',{token:managerToken})).status,403);

    const code=`IT-${Date.now()}`;
    const createdPlant=await request('/plants',{method:'POST',token:adminToken,body:{plant_code:code,name:'Integration Test Plant',location:'Test City',capacity_mw:1.25,commissioned_on:'2025-01-01',status:'operational',expected_daily_kwh:100}});
    assert.equal(createdPlant.status,201);plantId=createdPlant.data.id;
    assert.equal((await request('/plants',{token:adminToken,query:{search:code}})).data.length,1);
    assert.equal((await request(`/plants/${plantId}`,{method:'PUT',token:adminToken,body:{...createdPlant.data,name:'Integration Test Plant Updated'}})).status,200);
    assert.equal((await request('/plants',{method:'POST',token:managerToken,body:{plant_code:`DENY-${code}`,name:'Denied',location:'Test',capacity_mw:1,commissioned_on:'2025-01-01',status:'operational',expected_daily_kwh:1}})).status,403);
    assert.equal((await request('/plants',{token:managerToken,query:{search:code}})).data.length,0);

    const createdInverter=await request('/inverters',{method:'POST',token:adminToken,body:{plant_id:plantId,inverter_code:`INV-${code}`,name:'Integration inverter',rated_kw:1250,status:'healthy'}});
    assert.equal(createdInverter.status,201);inverterId=createdInverter.data.id;
    assert.equal((await request(`/inverters/${inverterId}`,{token:adminToken})).status,200);
    assert.equal((await request(`/inverters/${inverterId}`,{method:'PUT',token:adminToken,body:{plant_id:plantId,inverter_code:`INV-${code}`,name:'Updated inverter',rated_kw:1250,status:'warning'}})).status,200);
    assert.equal((await request('/inverters',{method:'POST',token:managerToken,body:{plant_id:plantId,inverter_code:`NO-${code}`,name:'Denied',rated_kw:100,status:'healthy'}})).status,403);
    await query('INSERT INTO generation_readings(inverter_id,reading_date,expected_kwh,actual_kwh) VALUES (?,CURDATE(),100,80)',[inverterId]);
    const performance=await request('/analytics/performance',{token:adminToken});
    const observed=performance.data.find(x=>x.inverter_code===`INV-${code}`);
    assert.ok(observed);assert.equal(Number(observed.deviation_pct),20);
    assert.equal(observed.status,'warning');

    const detection1=await request('/analytics/run-detection',{method:'POST',token:adminToken,query:{plant_id:plantId}});
    assert.equal(detection1.status,200);assert.equal(detection1.data.created,1);
    const detection2=await request('/analytics/run-detection',{method:'POST',token:adminToken,query:{plant_id:plantId}});
    assert.equal(detection2.status,200);assert.equal(detection2.data.created,0);
    const alertRows=await request('/alerts',{token:adminToken,query:{plant_id:plantId}});
    assert.equal(alertRows.data.filter(a=>a.inverter_id===inverterId&&a.status==='open').length,1);const detectedAlert=alertRows.data.find(a=>a.inverter_id===inverterId);assert.equal((await request(`/alerts/${detectedAlert.id}`,{method:'PUT',token:adminToken,body:{status:'acknowledged'}})).status,200);
    await query('UPDATE generation_readings SET actual_kwh=92 WHERE inverter_id=? AND reading_date=CURDATE()',[inverterId]);
    const escalated=await request('/analytics/run-detection',{method:'POST',token:adminToken,query:{plant_id:plantId}});
    assert.equal(escalated.data.created,0);
    const warningAlert=(await request('/alerts',{token:adminToken,query:{plant_id:plantId}})).data.find(a=>a.inverter_id===inverterId&&a.status==='acknowledged');
    assert.equal(warningAlert.severity,'warning');assert.equal(warningAlert.status,'acknowledged');
    await query('UPDATE generation_readings SET actual_kwh=98 WHERE inverter_id=? AND reading_date=CURDATE()',[inverterId]);
    const reconciled=await request('/analytics/run-detection',{method:'POST',token:adminToken,query:{plant_id:plantId}});
    assert.ok(reconciled.data.resolved>=1);
    const resolvedAlerts=await request('/alerts',{token:adminToken,query:{plant_id:plantId,status:'resolved'}});
    assert.equal(resolvedAlerts.data.filter(a=>a.inverter_id===inverterId).length,1);
    assert.equal((await request('/analytics/run-detection',{method:'POST',token:managerToken})).status,403);

    const revenue=await request('/analytics/revenue-impact',{token:adminToken});
    const impact=revenue.data.rows.find(r=>r.plant_id===plantId);
    assert.ok(impact);assert.equal(Number(impact.shortfall_kwh),2);assert.equal(Number(impact.tariff_inr),5);assert.equal(Number(impact.estimated_loss_inr),10);
    const [{today}]=await query('SELECT CURDATE() today');const report=await request('/reports',{token:adminToken,query:{from:today,to:today}});
    assert.ok(report.data.some(r=>r.inverter_code===`INV-${code}`&&Number(r.estimated_loss_inr)===10),JSON.stringify(report.data.find(r=>r.inverter_code===`INV-${code}`)||report.data.slice(0,1)));
    const overview=await request('/analytics/overview',{token:adminToken});
    const [dbPlants]=await query('SELECT COUNT(*) n FROM solar_plants');const [dbAlerts]=await query("SELECT COUNT(*) n FROM performance_alerts WHERE status IN ('open','acknowledged')");const [dbTickets]=await query("SELECT COUNT(*) n FROM maintenance_tickets WHERE status NOT IN ('resolved','closed')");assert.equal(Number(overview.data.kpis.total_plants),Number(dbPlants.n));assert.equal(Number(overview.data.kpis.active_alerts),Number(dbAlerts.n),JSON.stringify({kpis:overview.data.kpis,dbAlerts}));assert.equal(Number(overview.data.kpis.pending_tickets),Number(dbTickets.n));
    const answer=await request('/ai/ask',{method:'POST',token:adminToken,body:{question:'What is the estimated revenue impact this month?'}});
    assert.equal(answer.status,200);const [monthly]=await query("SELECT ROUND(SUM(GREATEST(expected_kwh-actual_kwh,0))*5,2) n FROM generation_readings WHERE reading_date>=DATE_FORMAT(CURDATE(),'%Y-%m-01')");assert.equal(Number(answer.data.basis.monthly_estimated_loss_inr),Number(monthly.n));

    const plantList=await request('/plants',{token:managerToken});const assignedPlant=plantList.data[0];assert.ok(assignedPlant);
    const managerCreated=await request('/maintenance',{method:'POST',token:managerToken,body:{title:'Manager integration ticket',description:'Check status permission rules.',plant_id:assignedPlant.id,priority:'low'}});
    assert.equal(managerCreated.status,201);managerTicketId=managerCreated.data.id;
    assert.equal((await request(`/maintenance/${managerTicketId}`,{method:'PUT',token:managerToken,body:{status:'assigned'}})).status,200);
    assert.equal((await request(`/maintenance/${managerTicketId}`,{method:'PUT',token:managerToken,body:{priority:'critical'}})).status,403);
    const adminCreated=await request('/maintenance',{method:'POST',token:adminToken,body:{title:'Admin integration ticket',description:'Exercise CRUD and delete.',plant_id:plantId,inverter_id:inverterId,priority:'high'}});
    assert.equal(adminCreated.status,201);adminTicketId=adminCreated.data.id;
    assert.ok((await request('/maintenance',{token:adminToken,query:{search:'Admin integration ticket'}})).data.some(t=>t.id===adminTicketId));
    assert.equal((await request(`/maintenance/${adminTicketId}`,{method:'PUT',token:adminToken,body:{status:'in_progress',priority:'critical'}})).status,200);
    assert.equal((await request(`/maintenance/${adminTicketId}`,{method:'DELETE',token:adminToken})).status,204);adminTicketId=null;
    assert.equal((await request(`/maintenance/${managerTicketId}`,{method:'DELETE',token:managerToken})).status,403);
    assert.equal((await request(`/maintenance/${managerTicketId}`,{method:'DELETE',token:adminToken})).status,204);managerTicketId=null;
    assert.equal((await request(`/inverters/${inverterId}`,{method:'DELETE',token:adminToken})).status,204);inverterId=null;
    assert.equal((await request(`/plants/${plantId}`,{method:'DELETE',token:adminToken})).status,204);plantId=null;
  }finally{
    if(adminTicketId)await query('DELETE FROM maintenance_tickets WHERE id=?',[adminTicketId]);
    if(managerTicketId)await query('DELETE FROM maintenance_tickets WHERE id=?',[managerTicketId]);
    if(plantId)await query('DELETE FROM solar_plants WHERE id=?',[plantId]);
    const closed=new Promise(resolve=>server.close(resolve));server.closeAllConnections();await closed;await pool.end();
  }
});

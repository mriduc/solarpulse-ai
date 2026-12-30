import dotenv from 'dotenv'; import mysql from 'mysql2/promise'; import bcrypt from 'bcryptjs'; import fsSync from 'node:fs';
dotenv.config();
const dbName=process.env.DB_NAME||'solarpulse';
const serverPublicKey=process.env.DB_SERVER_PUBLIC_KEY?fsSync.readFileSync(process.env.DB_SERVER_PUBLIC_KEY):undefined;
const conn=await mysql.createConnection({host:process.env.DB_HOST||'127.0.0.1',port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER||'root',password:process.env.DB_PASSWORD||'',serverPublicKey});
await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`); await conn.changeUser({database:dbName});
import fs from 'node:fs/promises';
const schema=(await fs.readFile(new URL('./schema.sql',import.meta.url),'utf8')).replace(/CREATE DATABASE[^;]+;|USE [^;]+;/g,'');
for(const stmt of schema.split(';').map(s=>s.trim()).filter(Boolean)) await conn.query(stmt);
const [userRows]=await conn.query('SELECT COUNT(*) n FROM users');
if(!userRows[0].n){
 await conn.beginTransaction();try{
 const adminHash=await bcrypt.hash('SunGridDemo!26',12), managerHash=await bcrypt.hash('AssetDemo!26',12);
 await conn.query('INSERT INTO users(name,email,password_hash,role) VALUES (?,?,?,?),(?,?,?,?)',['Aarav Mehta','admin@sungrid.demo',adminHash,'admin','Priya Shah','manager@sungrid.demo',managerHash,'asset_manager']);
 const plants=[['SG-JAI-01','Jaipur Solar Park','Jaipur, Rajasthan',12.5,'2021-03-18','operational',62000],['SG-PUN-02','Pune Valley Solar','Pune, Maharashtra',8.2,'2022-08-05','degraded',40800],['SG-KOC-03','Kochi Coastal Solar','Kochi, Kerala',6.8,'2023-01-12','operational',33200]];
 for(const p of plants) await conn.query('INSERT INTO solar_plants(plant_code,name,location,capacity_mw,commissioned_on,status,expected_daily_kwh) VALUES (?,?,?,?,?,?,?)',p);
 const [plantRows]=await conn.query('SELECT id,plant_code,expected_daily_kwh FROM solar_plants'); const ids=Object.fromEntries(plantRows.map(p=>[p.plant_code,p.id]));
 const [users]=await conn.query('SELECT id,role FROM users'); const admin=users.find(u=>u.role==='admin').id, manager=users.find(u=>u.role==='asset_manager').id;
 for(const p of plantRows) await conn.query('INSERT INTO user_plants(user_id,plant_id) VALUES (?,?)',[manager,p.id]);
 const inverterIds=[];
 for(const [plantCode,prefix] of [['SG-JAI-01','JAI'],['SG-PUN-02','PUN'],['SG-KOC-03','KOC']]) for(let n=1;n<=6;n++){
   const code=`INV-${prefix}-${String(n).padStart(2,'0')}`; const status=(plantCode==='SG-PUN-02'&&n===2)?'offline':(n===4?'underperforming':(n===5?'warning':'healthy'));
   const [res]=await conn.query('INSERT INTO inverters(plant_id,inverter_code,name,rated_kw,status,last_updated) VALUES (?,?,?,?,?,NOW())',[ids[plantCode],code,`${prefix} Inverter ${String(n).padStart(2,'0')}`,1250,status]); inverterIds.push({id:res.insertId,plant:plantCode,n,status});
   for(let day=29;day>=0;day--){const expected=Number((Number(plantRows.find(p=>p.plant_code===plantCode).expected_daily_kwh)/6*(0.97+(((n*7+day*3)%7)/100))).toFixed(1)); let factor=status==='offline'?0:status==='underperforming'?.77:status==='warning'?.91:.96+(((n+day)%9)/100); const actual=Number((expected*factor).toFixed(1)); await conn.query('INSERT INTO generation_readings(inverter_id,reading_date,expected_kwh,actual_kwh) VALUES (?,DATE_SUB(CURDATE(),INTERVAL ? DAY),?,?)',[res.insertId,day,expected,actual]);}
 }
 await conn.query('INSERT INTO electricity_tariffs(plant_id,rate_per_kwh,currency,effective_from) VALUES (NULL,5.000,\'INR\',CURDATE())');
 for(let i=0;i<9;i++){const inv=inverterIds[(i*2+2)%inverterIds.length],sev=i%3===0?'critical':'warning';await conn.query('INSERT INTO performance_alerts(plant_id,inverter_id,alert_type,severity,description,status,estimated_energy_loss_kwh,assigned_user_id,condition_key,detected_at) VALUES (?,?,?,?,?,?,?,?,?,DATE_SUB(NOW(),INTERVAL ? DAY))',[ids[inv.plant],inv.id,i===1?'Equipment offline':'Performance deviation',sev,`${inv.status==='offline'?'No generation reading detected':'Generation is below the configured expected range'} for ${inv.status==='offline'?'offline equipment':'the latest reporting period'}. Simulated demo observation.`,i<5?'open':i<7?'acknowledged':'resolved',i===1?870:185,manager,`seed-${i}`,i]);}
 for(let i=0;i<9;i++){const inv=inverterIds[(i*2+1)%inverterIds.length];await conn.query('INSERT INTO maintenance_tickets(ticket_code,title,description,plant_id,inverter_id,priority,assigned_user_id,status,due_date,created_at) VALUES (?,?,?,?,?,?,?,?,DATE_ADD(CURDATE(),INTERVAL ? DAY),DATE_SUB(NOW(),INTERVAL ? DAY))',[`WO-2026-${String(i+1).padStart(3,'0')}`,['Inspect DC isolator','Thermal inspection','Review inverter output','Clean cooling filters'][i%4],'Investigate simulated performance alert and record inspection outcome.',ids[inv.plant],inv.id,['critical','high','medium'][i%3],manager,['open','assigned','in_progress','resolved'][i%4],i-3,i]);}
 await conn.commit();console.log('Seeded SolarPulse demo records. Admin: admin@sungrid.demo / SunGridDemo!26; manager: manager@sungrid.demo / AssetDemo!26');
 }catch(error){await conn.rollback();throw error}
} else console.log('Database already contains users; seed skipped.');
await conn.end();

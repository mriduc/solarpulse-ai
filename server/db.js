import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import fs from 'node:fs';
dotenv.config();
const serverPublicKey=process.env.DB_SERVER_PUBLIC_KEY?fs.readFileSync(process.env.DB_SERVER_PUBLIC_KEY):undefined;
export const pool = mysql.createPool({host:process.env.DB_HOST||'127.0.0.1',port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER||'root',password:process.env.DB_PASSWORD||'',database:process.env.DB_NAME||'solarpulse',serverPublicKey,waitForConnections:true,connectionLimit:10,dateStrings:true,decimalNumbers:true});
export const query = async (sql,params=[]) => { const [rows]=await pool.execute(sql,params); return rows; };

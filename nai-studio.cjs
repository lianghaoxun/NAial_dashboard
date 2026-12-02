const http = require('node:http');
const {readFile} = require('node:fs/promises');
const path = require('node:path');
const {Readable} = require('node:stream');
const {pipeline} = require('node:stream/promises');
const port = Number(process.env.NAI_PORT || 8765);
const bind = process.env.NAI_BIND || '127.0.0.1';
const maxConcurrent = Number(process.env.NAI_MAX_CONCURRENT || 40);
const extraHosts = new Set((process.env.NAI_ALLOWED_HOSTS || '').split(',').map(v => v.trim().toLowerCase()).filter(Boolean));
const extraOrigins = new Set((process.env.NAI_ALLOWED_ORIGINS || '').split(',').map(v => v.trim().toLowerCase()).filter(Boolean));
const upstreamBase = (process.env.NAI_UPSTREAM || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const accessToken = (process.env.NAI_ACCESS_TOKEN || '').trim();
const relayKey = (process.env.NAI_RELAY_KEY || '').trim();
const {defaultModel, models} = require('./nai-models.config.cjs');
let active = 0;

function hostnameOf(value){
  const raw = String(value || '').trim();
  if (!raw) return '';
  try { return new URL(raw.includes('://') ? raw : 'http://' + raw).hostname.toLowerCase(); } catch { return ''; }
}
function hostAllowed(hostHeader){
  const hostname = hostnameOf(hostHeader);
  if (!hostname) return false;
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]') return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) return true;
  return extraHosts.has(hostname);
}
function originAllowed(origin, hostHeader){
  if (!origin) return true;
  const normalized = String(origin).trim().toLowerCase();
  if (extraOrigins.has(normalized)) return true;
  const originHost = hostnameOf(normalized);
  const requestHost = hostnameOf(hostHeader);
  return !!originHost && originHost === requestHost;
}
function sizeAllowed(rule, size){
  const match = /^(\d{1,4})x(\d{1,4})$/.exec(String(size || ''));
  if (!match) return false;
  const width = Number(match[1]), height = Number(match[2]);
  return width >= rule.min && height >= rule.min && width <= rule.max && height <= rule.max &&
    width % rule.multiple === 0 && height % rule.multiple === 0 && width * height <= rule.maxPixels;
}
http.createServer(async (req, res) => {
  let controller, timer;
  const cancel = () => controller.abort();
  try {
    const pathname = (req.url || '').split('?')[0];
    if (!hostAllowed(req.headers.host)) { res.writeHead(403).end(); return; }
    if (req.method === 'GET' && pathname === '/models') { res.writeHead(200, {'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(models)); return; }
    if (req.method === 'GET' && pathname === '/') {
      const page = await readFile(path.join(__dirname, 'NAI本地绘图.html'));
      res.writeHead(200, {'Content-Type':'text/html; charset=utf-8','X-Frame-Options':'DENY'}).end(page); return;
    }
    if (pathname !== '/generate' || req.method !== 'POST') { res.writeHead(404).end(); return; }
    if (!originAllowed(req.headers.origin, req.headers.host) || req.headers['content-type'] !== 'application/json') { res.writeHead(403).end(); return; }
    const clientKey = String(req.headers['x-access-token'] || '').trim();
    if (accessToken && clientKey !== accessToken) { res.writeHead(401, {Connection:'close','Content-Type':'application/json'}).end(JSON.stringify({error:{message:'访问口令不正确'}})); return; }
    const outboundKey = relayKey || (accessToken ? '' : clientKey);
    if (!outboundKey) { res.writeHead(401, {Connection:'close','Content-Type':'application/json'}).end(JSON.stringify({error:{message: accessToken ? '服务端缺少出站密钥 NAI_RELAY_KEY' : '请填写中转站密钥（设置 → 访问口令）'}})); return; }
    if (active >= maxConcurrent) { res.writeHead(429, {Connection:'close','Content-Type':'application/json','Retry-After':'5'}).end(JSON.stringify({error:{message:'生成请求已达上限（'+maxConcurrent+'），请稍后重试'}})); return; }
    controller = new AbortController();
    active++;
    res.once('close', cancel);
    let chunks = [], length = 0;
    for await (const chunk of req) { length += chunk.length; if (length > 14*1024*1024) { res.writeHead(413).end(); return; } chunks.push(chunk); }
    let body; try { body = JSON.parse(Buffer.concat(chunks)); } catch { res.writeHead(400).end('请求不是 JSON'); return; }
    if (!body || typeof body.prompt !== 'string' || !body.prompt.trim()) { res.writeHead(400).end('请输入提示词'); return; }
    const {image,prompt,model=defaultModel,size='1024x1024',steps,negative_prompt,sampler} = body;
    const caps=typeof model==='string' && Object.hasOwn(models,model) && models[model];
    if (!caps || !sizeAllowed(caps.sizeRule,size) || (image!==undefined && !caps.reference) || (caps.mask ? !image || !body.mask : body.mask!==undefined) ||
        (steps!==undefined && (!Number.isInteger(steps) || steps<caps.steps.min || steps>caps.steps.max)) ||
        (sampler!==undefined && !caps.samplers.includes(sampler)) ||
        (negative_prompt!==undefined && (!caps.negative || typeof negative_prompt!=='string'))) {
      res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:{message:'该模型未开放所选尺寸或参数，请刷新后重新选择。'}}));return;
    }
    const params = {prompt,model,n:1,response_format:'b64_json'};
    for (const [key,value] of Object.entries({size,steps,negative_prompt,sampler})) {
      if (value !== undefined) params[key] = value;
    }
    const headers = {Authorization:'Bearer '+outboundKey};
    for (const [key,value] of [['image',image],['mask',body.mask]]) {
      if(value===undefined)continue;
      const prefix='data:image/png;base64,';
      if(typeof value!=='string'||!value.startsWith(prefix)||value.length-prefix.length>4*Math.ceil(5*1024*1024/3)) {res.writeHead(400).end('请选择不超过 5 MB 的 PNG');return;}
      const header=Buffer.from(value.slice(prefix.length,prefix.length+40),'base64');
      if(header.length<24 || header.subarray(0,8).toString('hex')!=='89504e470d0a1a0a' || (caps.mask && `${header.readUInt32BE(16)}x${header.readUInt32BE(20)}`!==size)) {res.writeHead(400).end('需要有效 PNG；局部重绘的原图和蒙版须与输出尺寸一致');return;}
      params[key]=value;
    }
    if(image && !caps.mask){params.strength=0.18;params.noise=0;}
    headers['Content-Type']='application/json'; const payload=JSON.stringify(params);
    timer = setTimeout(cancel, 300000);
    const {signal} = controller;
    const upstream = await fetch(upstreamBase + '/v1/images/generations', {method:'POST',headers,body:payload,signal});
    res.writeHead(upstream.status, {'Content-Type':'application/json','Cache-Control':'no-store'});
    if (upstream.body) await pipeline(Readable.fromWeb(upstream.body), res, {signal});
    else res.end();
  } catch(e) {
    if (!res.destroyed && !res.headersSent) res.writeHead(502).end('中转站请求失败：'+(e.cause?.message || e.message));
    else if (!res.destroyed) res.destroy();
  } finally {
    if (controller) {
      clearTimeout(timer);
      res.off('close', cancel);
      active--;
    }
  }
}).listen(port, bind, ()=>console.log('NAI 绘图工作台：http://' + bind + ':' + port + ' · 并发上限 ' + maxConcurrent));

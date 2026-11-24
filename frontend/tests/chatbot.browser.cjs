// All API responses are fictitious. No external LLM requests, patient changes or calendar events.
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const WEB=process.env.NURA_WEB_URL||'http://127.0.0.1:4179'
;(async()=>{
const browser=await chromium.launch({channel:'msedge',headless:true})
try{for(const role of ['Paciente','Nutrióloga','Psicóloga'])for(const width of [390,1440]){
 const page=await browser.newPage({viewport:{width,height:900}}),errors=[],questions=[]
 let fail=false
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url())
  if(!['8000','8001'].includes(u.port)&&!u.pathname.startsWith('/backend/')&&!u.pathname.startsWith('/agenda-api/'))return route.continue()
  const path=u.pathname.replace(/^\/backend|^\/agenda-api/,''),method=route.request().method()
  let data={},status=200
  if(path==='/login')data={access_token:'fake-session',expires_in:3600}
  else if(path==='/perfil')data={nombre:'Cuenta ficticia',correo:'fixture@example.com',rol:role,metas:[],cedula_profesional:'fixture',telefono:''}
  else if(path==='/auth/google/config')data={enabled:false}
  else if(path==='/api/v1/chat'){
   assert.equal(method,'POST');assert.equal(route.request().headers().authorization,'Bearer fake-session')
   const body=route.request().postDataJSON();assert.equal(body.rol,undefined);questions.push(body.pregunta)
   if(fail){status=503;data={detail:'Agenda temporalmente no disponible'}}
   else data={respuesta:body.pregunta.includes('cita')?'Tu próxima cita es: sesión ficticia de mañana.':'Curso de ejemplo · 4 lugares disponibles.',intencion:'fixture',encontrado:true}
  }
  else if(path==='/api/v1/workshops'||path==='/api/facebook/pins')data=[]
  else if(path==='/api/facebook/posts')data={posts:[],next_cursor:null}
  else data={citas:[],especialistas:[],sesiones:[],entradas:[],reagendas:[],contrapropuestas:[],franjas:[],total:0}
  await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)})
 })
 await page.goto(WEB+'/iniciar-sesion')
 await page.locator('#login-correo').fill('fixture@example.com');await page.locator('#login-password').fill('fixture-password');await page.locator('button[type=submit]').click()
 const assistantButton=page.getByRole('button',{name:'Asistente',exact:true})
 // Patient mobile uses the More menu for secondary sections; professional mobile can scroll its navigation.
 if(!await assistantButton.isVisible()){
  const more=page.getByRole('button',{name:/Más/});if(await more.count())await more.first().click()
 }
 await assistantButton.click()
 const chat=page.getByRole('region',{name:'Asistente NURA',exact:true})
 await chat.waitFor()
 if(role==='Psicóloga')assert.equal(await chat.getByRole('button',{name:'¿Cuántos pacientes tengo asignados?',exact:true}).count(),0)
 await chat.getByLabel('Escribe tu pregunta',{exact:true}).fill('Qué cursos hay disponibles')
 await chat.getByRole('button',{name:'Enviar pregunta',exact:true}).click()
 await chat.getByRole('log').locator('p').filter({hasText:'Curso de ejemplo · 4 lugares disponibles.'}).waitFor()
 fail=true
 await chat.getByLabel('Escribe tu pregunta',{exact:true}).fill('mi próxima cita')
 await chat.getByRole('button',{name:'Enviar pregunta',exact:true}).click()
 await chat.getByRole('alert').waitFor();assert.equal(questions.length,2)
 fail=false;await chat.getByRole('button',{name:'Reintentar',exact:true}).click()
 await chat.getByRole('log').locator('p').filter({hasText:'Tu próxima cita es: sesión ficticia de mañana.'}).waitFor()
 assert.equal(questions.length,3)
 await chat.getByRole('button',{name:'Nueva conversación',exact:true}).click()
 assert.equal(await chat.getByRole('log').locator('p').filter({hasText:'Curso de ejemplo · 4 lugares disponibles.'}).count(),0)
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('fake-session')),false)
 assert.deepEqual(errors,[])
 console.log(role+' '+width+'px: consulta, error/reintento explícito, nueva conversación y permisos visuales OK')
 await page.close()
}}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

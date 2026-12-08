const assert = require('node:assert/strict')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core')
const WEB=process.env.NURA_WEB_URL || 'http://localhost:5173'
const day='2030-01-02', zone='America/Mazatlan'
async function screen(browser,width,role,cita,bookings,acceptances) {
 const context=await browser.newContext({viewport:{width,height:900},timezoneId:zone})
 const page=await context.newPage();page.setDefaultTimeout(15000)
 await page.clock.install({time:new Date('2030-01-01T18:00:00Z')})
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('Error de interfaz:',e.message)})
 const slot={id_franja:1,inicio_utc:day+'T17:00:00Z',fin_utc:day+'T18:00:00Z',inicio_local:day+'T10:00:00-07:00',fin_local:day+'T11:00:00-07:00',duracion_minutos:60,modalidades:['presencial','virtual']}
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url())
  const api=['8000','8001'].includes(u.port)||/^\/(backend|agenda-api)\//.test(u.pathname)
  if(!api)return route.continue()
  const path=u.pathname.replace(/^\/backend|^\/agenda-api/,'')
  let data={}
  if(path.startsWith('/session/')) data={access_token:'fixture-modalidad',expires_in:3600}
  else if(path==='/perfil')data={nombre:'Cuenta sintética',correo:'fixture@example.invalid',rol:role,tiene_avatar:false}
  else if(path==='/auth/google/config')data={enabled:false}
  else if(path==='/health')data={status:'ok'}
  else if(path==='/api/agenda/especialistas')data={especialistas:[{id_especialista:1,nombre:'Nutrióloga sintética',especialidad:'Nutrición',precio_centavos:10000}]}
  else if(path==='/api/agenda/citas'&&req.method()==='POST'){
   const body=req.postDataJSON();bookings.push(body);cita={...slot,id_cita:71,id_especialista:1,id_paciente:2,nombre_paciente:'Paciente sintética',modalidad:body.modalidad,estado:'pendiente',estado_pago:'no_requerido',precio_centavos:10000,solicitud_vence:day+'T16:00:00Z'};data=cita
  } else if(path==='/api/agenda/citas')data={citas:cita?[cita]:[]}
  else if(path==='/api/agenda/citas/71/aceptar'){
   const body=req.postDataJSON();acceptances.push(body);data={id_cita:71,estado:'pendiente_pago',precio_centavos:10000};cita={...cita,modalidad:body.modalidad,estado:'pendiente_pago'}
  } else if(path.includes('/horarios'))data={horarios:[slot]}
  else if(path==='/api/agenda/contrapropuestas')data={contrapropuestas:[]}
  else if(path==='/api/agenda/reagendas')data={reagendas:[]}
  else if(path==='/api/agenda/pagos')data={pagos:[]}
  else if(path==='/api/agenda/franjas')data=[]
  else if(path==='/api/agenda/tarifa')data={precio_centavos:10000}
  else if(path==='/api/agenda/consultorio')data={ubicacion:'Consultorio sintético',direccion:'Calle sintética'}
  else if(path==='/api/v1/workshops')data=[]
  else if(path==='/api/v1/actividades/calendario')data={sesiones:[],fichas:[]}
  else if(path==='/diario'||path==='/especialista/diario')data={entradas:[],total:0}
  else if(path.includes('notificaciones'))data={notificaciones:[],no_leidas:0}
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data),headers:{'Access-Control-Allow-Origin':WEB,'Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'}})
 })
 await page.goto(WEB+'/mi-espacio?seccion='+encodeURIComponent(role==='Paciente'?'Agenda':'Agenda y Citas'))
 return {page,context,errors}
}
;(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true})
 try{
  for(const width of [390,1440])for(const mode of ['presencial','virtual']){
   const bookings=[],acceptances=[]
   const patient=await screen(browser,width,'Paciente',null,bookings,acceptances)
   await patient.page.getByRole('button',{name:'Agendar cita',exact:true}).first().click()
   await patient.page.locator('#agenda-date').fill(day)
   await patient.page.getByRole('radio').first().check()
   const submit=patient.page.getByRole('button',{name:'Reservar cita',exact:true})
   assert(await submit.isDisabled())
   await patient.page.getByLabel('Modalidad de la cita',{exact:true}).selectOption(mode)
   await submit.click()
   await patient.page.waitForResponse(r=>r.request().method()==='GET'&&r.url().includes('/api/agenda/citas'))
   assert.equal(bookings[0]?.modalidad,mode)
   assert.deepEqual(patient.errors,[])
   await patient.context.close()
   const cita={id_cita:71,id_especialista:1,id_paciente:2,nombre_paciente:'Paciente sintética',inicio_utc:day+'T17:00:00Z',fin_utc:day+'T18:00:00Z',inicio_local:day+'T10:00:00-07:00',fin_local:day+'T11:00:00-07:00',modalidad:mode,estado:'pendiente',precio_centavos:10000,solicitud_vence:day+'T16:00:00Z'}
   const professional=await screen(browser,width,'Nutrióloga',cita,bookings,acceptances)
   await professional.page.getByRole('button',{name:/1 solicitud nueva/}).click()
   await professional.page.getByRole('button',{name:'Administrar',exact:true}).first().click()
   const select=professional.page.getByLabel('Modalidad al aceptar',{exact:true})
   assert.equal(await select.inputValue(),mode)
   await professional.page.getByRole('button',{name:'Rechazar con propuesta',exact:true}).click()
   const proposal=professional.page.locator('form.agenda-inline-form')
   await proposal.getByLabel('Modalidad propuesta').waitFor()
   assert.equal(await professional.page.getByLabel('Modalidad al aceptar',{exact:true}).count(),0)
   assert.equal(await professional.page.getByRole('button',{name:'Aceptar y avisar a la paciente',exact:true}).count(),0)
   await proposal.getByRole('button',{name:'Cerrar',exact:true}).click()
   assert.equal(await select.inputValue(),mode)
   assert.equal(await professional.page.getByLabel('Modalidad propuesta').count(),0)
   const other=mode==='presencial'?'virtual':'presencial'
   await select.selectOption(other)
   await professional.page.getByRole('button',{name:'Aceptar y avisar a la paciente',exact:true}).click()
   await professional.page.getByText(/La paciente tiene 48 horas para pagar/).waitFor()
   assert.equal(acceptances[0]?.modalidad,other)
   assert.deepEqual(professional.errors,[])
   await professional.context.close()
   console.log(`PASS ${width}px: paciente solicita ${mode}; profesional la ve preseleccionada y acepta cambio a ${other}.`)
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1})

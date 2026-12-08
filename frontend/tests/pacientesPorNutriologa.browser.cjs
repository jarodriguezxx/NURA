const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const WEB='http://localhost:5173'
async function login(page, email) {
  await page.goto(WEB+'/iniciar-sesion')
  await page.locator('#login-correo').fill(email)
  await page.locator('#login-password').fill('Demo-local-2026!')
  await page.locator('button[type=submit]').click()
  await page.waitForURL('**/mi-espacio**')
  await page.goto(WEB+'/mi-espacio?seccion=Pacientes')
}
;(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true})
 try {
  for(const width of [390,1440]) {
   const context=await browser.newContext({viewport:{width,height:900},timezoneId:'America/Mazatlan'})
   const pages=[];const errors=[]
   for(const [email,own,other] of [['ivonne@demo.local','Ana · Paciente de Ivonne','Beatriz · Paciente de Verónica'],['veronica@demo.local','Beatriz · Paciente de Verónica','Ana · Paciente de Ivonne']]) {
    const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));pages.push(page)
    await login(page,email)
    await page.getByText(own,{exact:true}).waitFor()
    assert.equal(await page.getByText(other,{exact:true}).count(),0)
    await page.getByRole('button',{name:'Ver expediente',exact:true}).first().click()
    await page.getByRole('button',{name:'Diario',exact:true}).last().click()
    await page.getByRole('button',{name:new RegExp('Alimento ficticio '+(email.startsWith('ivonne')?'101':'102'))}).click()
    await page.getByText('Alimento ficticio '+(email.startsWith('ivonne')?'101':'102'),{exact:true}).waitFor()
    await page.screenshot({path:`multi-${email.split('@')[0]}-${width}.png`,fullPage:true})
   }
   for(const [index,name] of [[0,'Ivonne'],[1,'Verónica']]) {
    await pages[index].reload();await pages[index].getByRole('heading',{name:'Pacientes',exact:true}).waitFor()
    await pages[index].getByText(index===0?'Ana · Paciente de Ivonne':'Beatriz · Paciente de Verónica',{exact:true}).waitFor()
   }
   assert.deepEqual(errors,[])
   console.log(`PASS ${width}px: dos pestañas, pacientes y diarios distintos, sesión conservada al recargar.`)
   await context.close()
  }
  const context=await browser.newContext({viewport:{width:390,height:900}})
  const page=await context.newPage();await login(page,'admin@demo.local')
  await page.getByRole('heading',{name:'Pacientes por nutrióloga',exact:true}).waitFor()
  await page.getByText('Carla · Sin asignar',{exact:true}).waitFor()
  await page.getByLabel('Nutrióloga para Carla · Sin asignar').selectOption('6')
  await page.getByRole('button',{name:'Asignar paciente',exact:true}).click()
  await page.getByRole('status').filter({hasText:'Paciente asignada'}).waitFor()
  await page.getByText('Carla · Sin asignar',{exact:true}).waitFor()
  await page.getByRole('listitem').filter({hasText:'Carla · Sin asignar'}).getByText('Ivonne · Demo local',{exact:true}).waitFor()
  await page.screenshot({path:'multi-admin-asignacion-390.png',fullPage:true})
  assert.equal(await page.getByLabel('Nutrióloga para Carla · Sin asignar').count(),0)
  console.log('PASS: administrador asigna paciente desde móvil; selección deja de estar editable.')
  await context.close()
 } finally {await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1})

// All API responses and calendar URLs are fictitious; no external subscription is created.
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const WEB = process.env.NURA_WEB_URL || 'http://127.0.0.1:4179'
async function run() {
  const browser = await chromium.launch({channel:'msedge',headless:true})
  try {
    for (const width of [390,1440]) {
      const context=await browser.newContext({viewport:{width,height:1000}})
      const page=await context.newPage(), errors=[], writes=[]
      let active=false, fail=false, connected=false, syncing=false, googleEnabled=true
      const url='https://calendar.example.invalid/backend/calendario/suscripcion/fixture-private.ics'
      page.on('pageerror',e=>errors.push(e.message))
      await page.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.fixtureCopied=value}}});window.open=()=>({location:{replace:url=>{window.fixtureGoogleUrl=url}},close:()=>{window.fixturePopupClosed=true}})})
      await page.route('**/*',async route=>{
        const u=new URL(route.request().url())
        if (!['8000','8001'].includes(u.port) && !u.pathname.startsWith('/backend/') && !u.pathname.startsWith('/agenda-api/')) return route.continue()
        const path=u.pathname.replace(/^\/backend|^\/agenda-api/,''), method=route.request().method()
        let data={},status=200
        if (path==='/login') data={access_token:'fake-calendar-session',expires_in:3600}
        else if (path==='/perfil') data={nombre:'Paciente ficticia',correo:'fixture@example.com',rol:'Paciente',metas:[]}
        else if (path==='/auth/google/config') data={enabled:false}
        else if (path==='/auth/google/link') data={linked:false}
        else if (path==='/perfil/calendario') {
          if (method==='POST') {active=true; writes.push(method)}
          if (method==='DELETE') {active=false;writes.push(method)}
          data={activo:active,url:active?url:null}
          if (method==='POST' && fail) {status=503;data={detail:'No se pudo confirmar la conexion.'}}
        } else if (path==='/perfil/calendario/google') {
          if (method==='DELETE') {connected=false;writes.push('GOOGLE DELETE')}
          data={configurado:googleEnabled,conectado:connected,estado:connected?'conectado':'sin_conectar'}
        } else if (path==='/perfil/calendario/google/conectar') {
          writes.push('GOOGLE CONNECT');connected=true;data={url:'https://accounts.google.com/o/oauth2/v2/auth?fixture=true'}
        } else if (path==='/perfil/calendario/google/sincronizar') {
          syncing=true;writes.push('GOOGLE SYNC');data={actualizadas:1,pendientes:false}
        } else if (path==='/api/v1/workshops') data=[]
        else if (path==='/api/v1/actividades/calendario') data={sesiones:[]}
        else if (path.startsWith('/api/agenda/')) data={citas:[],especialistas:[],reagendas:[],contrapropuestas:[],pagos:[],franjas:[]}
        else data={entradas:[],notas:[],total:0}
        await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)})
      })
      await page.goto(WEB+'/iniciar-sesion')
      await page.locator('#login-correo').fill('fixture@example.com')
      await page.locator('#login-password').fill('fixture-password')
      await page.locator('button[type=submit]').click()
      await page.getByRole('button',{name:'Menú de cuenta',exact:true}).click()
      await page.getByRole('menuitem',{name:'Mi perfil',exact:true}).click()
      const panel=page.getByRole('region',{name:'Correo y calendario',exact:true})
      await panel.getByRole('button',{name:'Conectar con Google Calendar',exact:true}).click()
      await panel.getByText('Google Calendar conectado',{exact:true}).waitFor()
      await panel.getByRole('button',{name:'Sincronizar ahora',exact:true}).waitFor({state:'visible'})
      await page.waitForFunction(()=>window.fixturePopupClosed===true)
      await panel.getByText('Cuenta conectada y citas sincronizadas.',{exact:true}).waitFor()
      assert.equal(syncing,true)
      await panel.getByRole('button',{name:'Sincronizar ahora',exact:true}).click()
      await panel.getByText('Tus citas están actualizadas en Google Calendar.',{exact:true}).waitFor()
      await panel.getByRole('button',{name:'Desconectar Google Calendar',exact:true}).click()
      await panel.getByRole('button',{name:'Cancelar',exact:true}).click()
      assert.equal(connected,true)
      await panel.getByRole('button',{name:'Desconectar Google Calendar',exact:true}).click()
      await panel.getByRole('button',{name:'Confirmar desconexión',exact:true}).click()
      await panel.getByRole('button',{name:'Conectar con Google Calendar',exact:true}).waitFor()
      assert.deepEqual(writes,['GOOGLE CONNECT','GOOGLE SYNC','GOOGLE SYNC','GOOGLE DELETE'])
      writes.length=0
      await panel.getByRole('button',{name:'Activar calendario personal',exact:true}).click()
      await panel.getByText('Enlace activo',{exact:true}).waitFor()
      assert.equal(await panel.getByLabel('Tu enlace privado',{exact:true}).inputValue(),url)
      assert.equal(await panel.getByRole('link',{name:'Suscribirme en Apple Calendar'}).getAttribute('href'),url.replace('https:','webcal:'))
      await panel.getByRole('button',{name:'Copiar enlace',exact:true}).click()
      assert.equal(await page.evaluate(()=>window.fixtureCopied),url)
      await panel.getByText('Cómo añadirlo a mi calendario',{exact:true}).click()
      await panel.locator('p').filter({hasText:'Otros calendarios →'}).waitFor()
      await panel.getByRole('button',{name:'Desactivar enlace',exact:true}).click()
      await panel.getByRole('button',{name:'Activar calendario personal',exact:true}).waitFor()
      assert.equal(await panel.getByLabel('Tu enlace privado',{exact:true}).count(),0)
      fail=true
      await panel.getByRole('button',{name:'Activar calendario personal',exact:true}).click()
      await panel.getByRole('alert').waitFor()
      assert.deepEqual(writes,['POST','DELETE','POST'])
      await panel.getByRole('button',{name:'Consultar estado',exact:true}).click()
      await panel.getByText('Enlace activo',{exact:true}).waitFor()
      assert.deepEqual(writes,['POST','DELETE','POST'])
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
      assert.deepEqual(errors,[])
      assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('fixture-private')),false)
      console.log('Google y suscripción '+width+'px: activar, copiar, instrucciones, desactivar y recuperar estado sin reintento OK.')
      await context.close()
    }
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

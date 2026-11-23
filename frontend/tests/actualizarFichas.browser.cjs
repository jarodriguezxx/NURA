// Synthetic course and session only; no real content, files or enrollment is changed.
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const WEB=process.env.NURA_WEB_URL || 'http://127.0.0.1:4180'
async function run() {
  const browser=await chromium.launch({channel:'msedge',headless:true})
  try {
    for (const width of [390,1440]) {
      const context=await browser.newContext({viewport:{width,height:1000}})
      const page=await context.newPage(), errors=[]
      let phase=0, fail=false, reads=0
      const course={id:7,nombre:'Curso ficticio de actualizacion',estado:'Publicado',tipo_programa:'Curso',inscritas:1,cupo_maximo:10,solicitud:'Aceptada',palabras_clave:[],calendario:[],precio_centavos:0,modalidad:'En línea'}
      const active={id_actividad:17,titulo:'Actividad publicada',tipo:'Actividad',estado:'Activa',vista_previa:true,permite_archivo:true,instrucciones:'Instrucciones ficticias',mis_envios:[],recursos:[]}
      page.on('pageerror',e=>errors.push(e.message))
      await page.route('**/*',async route=>{
        const u=new URL(route.request().url())
        if (!['8000','8001'].includes(u.port) && !u.pathname.startsWith('/backend/') && !u.pathname.startsWith('/agenda-api/')) return route.continue()
        const path=u.pathname.replace(/^\/backend|^\/agenda-api/,'')
        let data={},status=200
        if (path==='/login') data={access_token:'fake-session',expires_in:3600}
        else if (path==='/perfil') data={nombre:'Paciente ficticia',correo:'fixture@example.com',rol:'Paciente'}
        else if (path==='/auth/google/config') data={enabled:false}
        else if (path==='/api/v1/workshops') data=[course]
        else if (path==='/api/v1/workshops/7') {
          reads++
          data={...course,actividades:phase===0?[]:[active,...(phase===2?[{...active,id_actividad:18,tipo:'Contenido',permite_archivo:false,titulo:'Contenido nuevo'}]:[])]}
          if (fail) {status=503;data={detail:'No se pudo actualizar el contenido.'}}
        } else if (path==='/api/v1/actividades/calendario') data={sesiones:[]}
        else if (path.startsWith('/api/agenda/')) data={citas:[],especialistas:[],reagendas:[],contrapropuestas:[],franjas:[],pagos:[]}
        else data={entradas:[],total:0}
        await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)})
      })
      await page.goto(WEB+'/iniciar-sesion?actividad=7')
      await page.locator('#login-correo').fill('fixture@example.com')
      await page.locator('#login-password').fill('fixture-password')
      await page.locator('button[type=submit]').click()
      await page.getByRole('heading',{name:'Todavía no hay actividades',exact:true}).waitFor()
      phase=1
      await page.getByRole('button',{name:'Actualizar contenido',exact:true}).click()
      await page.getByText('Actividad publicada',{exact:true}).waitFor()
      assert.equal(await page.getByRole('heading',{name:'Todavía no hay actividades',exact:true}).count(),0)
      await page.getByRole('button',{name:'Actualizar contenido',exact:true}).waitFor()
      phase=2
      await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
      await page.getByText('Contenido nuevo',{exact:true}).waitFor()
      await page.getByRole('button',{name:'Actualizar contenido',exact:true}).waitFor()
      fail=true
      await page.getByRole('button',{name:'Actualizar contenido',exact:true}).click()
      await page.getByRole('alert').filter({hasText:'No se pudo actualizar'}).waitFor()
      await page.getByText('Actividad publicada',{exact:true}).waitFor()
      fail=false
      await page.getByRole('button',{name:'Actualizar contenido',exact:true}).click()
      await page.getByRole('button',{name:'Actualizar contenido',exact:true}).waitFor()
      await page.getByRole('button',{name:'Enviar mi evidencia',exact:true}).click()
      await page.getByLabel('Comentario (opcional)',{exact:true}).fill('Comentario sin enviar')
      const before=reads
      await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
      await page.waitForTimeout(150)
      assert.equal(reads,before)
      assert.equal(await page.getByLabel('Comentario (opcional)',{exact:true}).inputValue(),'Comentario sin enviar')
      assert.equal(await page.getByRole('button',{name:'Actualizar contenido',exact:true}).isDisabled(),true)
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
      assert.deepEqual(errors,[])
      console.log('Fichas '+width+'px: actualizacion manual/foco, vista previa activa y borrador de evidencia conservado OK.')
      await context.close()
    }
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

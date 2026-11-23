// Synthetic API fixtures only; no course in the live system is deleted.
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const WEB = process.env.NURA_WEB_URL || 'http://127.0.0.1:4178'
async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    for (const width of [390, 1440]) {
      const context = await browser.newContext({ viewport: {width, height: 900} })
      const page = await context.newPage()
      const errors = [], mutations = []
      let allow = false
      let courses = [{id:991,nombre:'Curso ficticio eliminable',tipo_programa:'Curso',estado:'Borrador',cupo_maximo:10,inscritas:0,actividades:2}, {id:992,nombre:'Curso conservado',tipo_programa:'Curso',estado:'Publicado',cupo_maximo:10,inscritas:1,actividades:1}]
      page.on('pageerror', e => errors.push(e.message))
      await page.route('**/*', async route => {
        const url = new URL(route.request().url())
        if (!['8000','8001'].includes(url.port) && !url.pathname.startsWith('/backend/') && !url.pathname.startsWith('/agenda-api/')) return route.continue()
        const path = url.pathname.replace(/^\/backend|^\/agenda-api/, '')
        let data = {}, status = 200
        if (path === '/auth/google/config') data = {enabled:false}
        else if (path === '/login') data = {access_token:'fixture',expires_in:3600}
        else if (path === '/perfil') data = {rol:'Nutrióloga',nombre:'Profesional ficticia'}
        else if (path === '/api/v1/workshops') data = courses
        else if (path === '/api/v1/workshops/991' && route.request().method()==='DELETE') {
          mutations.push(path)
          if (!allow) {status=409;data={detail:'Este curso tiene solicitudes o historial y no se puede eliminar.'}}
          else {courses = courses.filter(c=>c.id!==991);data={eliminado:true,id:991}}
        } else if (path === '/api/v1/actividades/calendario') data = {sesiones:[]}
        else if (path.startsWith('/api/agenda/')) data = {citas:[],pagos:[],reagendas:[],contrapropuestas:[],franjas:[],especialistas:[]}
        else data = {total:0,notas:[],pacientes:[]}
        await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)})
      })
      await page.goto(WEB+'/iniciar-sesion')
      await page.locator('#login-correo').fill('fixture@example.com')
      await page.locator('#login-password').fill('fixture-password')
      await page.locator('button[type=submit]').click()
      await page.getByRole('button',{name:'Actividades',exact:true}).first().click()
      const remove = page.getByRole('button',{name:'Eliminar Curso ficticio eliminable',exact:true})
      await remove.click()
      const dialog = page.getByRole('dialog',{name:'Eliminar curso',exact:true})
      await dialog.waitFor()
      assert.match(await dialog.innerText(),/Curso ficticio eliminable/)
      assert.match(await dialog.innerText(),/Drive se conservar/)
      await dialog.getByRole('button',{name:'Cancelar',exact:true}).click()
      assert.equal(mutations.length,0)
      await remove.click()
      await page.keyboard.press('Escape')
      assert.equal(mutations.length,0)
      await remove.click()
      await dialog.getByRole('button',{name:'Confirmar eliminación',exact:true}).click()
      await dialog.getByRole('alert').waitFor()
      assert.equal(mutations.length,1)
      await dialog.getByRole('button',{name:'Cancelar',exact:true}).click()
      assert.equal(await remove.count(),1)
      allow=true
      await remove.click()
      await dialog.getByRole('button',{name:'Confirmar eliminación',exact:true}).click()
      await page.getByRole('status').filter({hasText:'Actividad eliminada correctamente.'}).waitFor()
      assert.equal(await remove.count(),0)
      assert.equal(mutations.length,2)
      await page.getByRole('heading',{name:'Curso conservado',exact:true}).waitFor()
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
      assert.deepEqual(errors,[])
      console.log('Eliminar curso '+width+'px: cancelar/Escape, bloqueo 409 y eliminacion confirmada OK.')
      await context.close()
    }
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

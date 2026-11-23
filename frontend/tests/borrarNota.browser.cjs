// Fictitious notes and mocked APIs only. Never deletes notes in the live system.
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const WEB=process.env.NURA_WEB_URL || 'http://127.0.0.1:4181'
async function run(){
  const browser=await chromium.launch({channel:'msedge',headless:true})
  try {
    for(const width of [390,1440]){
      const context=await browser.newContext({viewport:{width,height:1000}})
      const page=await context.newPage(), errors=[], deletes=[]
      let fail=true
      let notes=[{id_nota:1,texto:'Nota propia ficticia',id_cita:71,puede_eliminar:true},
        {id_nota:2,texto:'Nota de otra autora',id_cita:71,puede_eliminar:false},
        {id_nota:3,texto:'Nota general ficticia',id_cita:null,puede_eliminar:true}]
      notes=notes.map(n=>({...n,autor_nombre:'Autora ficticia',creada_en:'2026-11-23T17:00:00Z'}))
      page.on('pageerror',e=>errors.push(e.message))
      await page.route('**/*',async route=>{
        const u=new URL(route.request().url())
        if(!['8000','8001'].includes(u.port)&&!u.pathname.startsWith('/backend/')&&!u.pathname.startsWith('/agenda-api/'))return route.continue()
        const path=u.pathname.replace(/^\/backend|^\/agenda-api/,''),method=route.request().method()
        let data={},status=200
        if(path==='/login')data={access_token:'fixture',expires_in:3600}
        else if(path==='/perfil')data={nombre:'Profesional ficticia',correo:'fixture@example.com',rol:'Nutrióloga'}
        else if(path==='/auth/google/config')data={enabled:false}
        else if(path==='/pacientes')data={pacientes:[{id:999,id_expediente:999,nombre:'Paciente ficticia'}],total:1}
        else if(path==='/pacientes/999')data={paciente:{id_paciente:83,nombre:'Paciente ficticia'},expediente:{id_expediente:999,fecha_valoracion:'2026-11-23'},mediciones:[]}
        else if(path==='/pacientes/999/consultas')data={citas:[{id_cita:71,estado:'confirmada',modalidad:'virtual',fecha_inicio:'2026-11-23T17:00:00Z',fecha_fin:'2026-11-23T18:00:00Z'}]}
        else if(path==='/pacientes/999/notas'){
          const rows=notes.filter(n=>u.searchParams.get('independientes')==='true'?n.id_cita===null:n.id_cita===71)
          data={notas:rows,total:rows.length}
        }else if(path.startsWith('/pacientes/999/notas/')&&method==='DELETE'){
          const id=Number(path.split('/').pop());deletes.push(id)
          if(fail){status=503;data={detail:'No se pudo borrar la nota.'}}
          else{notes=notes.filter(n=>n.id_nota!==id);data={id_nota:id,eliminada:true}}
        }else if(path==='/api/v1/workshops')data=[]
        else if(path==='/api/v1/actividades/calendario')data={sesiones:[]}
        else if(path.startsWith('/api/agenda/'))data={citas:[],pagos:[],franjas:[],reagendas:[],contrapropuestas:[],especialistas:[]}
        else data={total:0,notas:[]}
        await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)})
      })
      await page.goto(WEB+'/iniciar-sesion')
      await page.locator('#login-correo').fill('fixture@example.com')
      await page.locator('#login-password').fill('fixture-password')
      await page.locator('button[type=submit]').click()
      await page.getByRole('button',{name:'Pacientes',exact:true}).first().click()
      await page.getByRole('button',{name:'Ver expediente',exact:true}).click()
      await page.getByRole('button',{name:'Citas y notas',exact:true}).click()
      await page.getByRole('button',{name:'Ver cita y notas',exact:true}).click()
      const own=page.locator('article').filter({has:page.getByText('Nota propia ficticia',{exact:true})})
      const other=page.locator('article').filter({has:page.getByText('Nota de otra autora',{exact:true})})
      await own.getByRole('button',{name:'Borrar nota',exact:true}).click()
      const dialog=page.getByRole('dialog',{name:'Borrar nota',exact:true})
      await dialog.getByRole('button',{name:'Cancelar',exact:true}).click()
      assert.deepEqual(deletes,[])
      await own.getByRole('button',{name:'Borrar nota',exact:true}).click()
      await page.keyboard.press('Escape')
      assert.deepEqual(deletes,[])
      assert.equal(await other.getByRole('button',{name:'Borrar nota',exact:true}).count(),0)
      await own.getByRole('button',{name:'Borrar nota',exact:true}).click()
      await dialog.getByRole('button',{name:'Confirmar borrado',exact:true}).click()
      await dialog.getByRole('alert').waitFor()
      assert.equal(await own.count(),1)
      await dialog.getByRole('button',{name:'Cancelar',exact:true}).click()
      fail=false
      await own.getByRole('button',{name:'Borrar nota',exact:true}).click()
      await dialog.getByRole('button',{name:'Confirmar borrado',exact:true}).click()
      await page.getByRole('status').filter({hasText:'Nota borrada.'}).waitFor()
      assert.equal(await own.count(),0)
      assert.equal(await other.count(),1)
      await page.getByRole('button',{name:'Volver a citas y notas',exact:true}).click()
      await page.getByText('Notas generales y de agendas anteriores',{exact:true}).click()
      await page.getByLabel('Observaciones',{exact:true}).fill('Borrador sin guardar')
      const general=page.locator('article').filter({has:page.getByText('Nota general ficticia',{exact:true})})
      await general.getByRole('button',{name:'Borrar nota',exact:true}).click()
      await dialog.getByRole('button',{name:'Confirmar borrado',exact:true}).click()
      await page.getByRole('status').filter({hasText:'Nota borrada.'}).waitFor()
      assert.equal(await general.count(),0)
      assert.equal(await page.getByLabel('Observaciones',{exact:true}).inputValue(),'Borrador sin guardar')
      assert.deepEqual(deletes,[1,1,3])
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
      assert.deepEqual(errors,[])
      console.log('Borrar nota '+width+'px: cancelar/Escape, error, permiso de autora, cita/general y borrador conservado OK.')
      await context.close()
    }
  } finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

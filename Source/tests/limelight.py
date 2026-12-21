"""Verify saved graphics controls, light switches and the 16-bit compatibility path."""
from playwright.sync_api import sync_playwright
import sys
errors=[]
with sync_playwright() as pw:
    settings={'executable_path':sys.argv[2]} if len(sys.argv)>2 else {}
    b=pw.chromium.launch(**settings,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for option in ['msaa','off','smooth','auto']:
        p=b.new_page(viewport={'width':1280,'height':720})
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda m:errors.append(m.text) if m.type=='error' or 'fallback' in m.text or 'Using general' in m.text else None)
        p.set_default_timeout(55000)
        if option=='off':
            p.add_init_script("""const get=WebGLRenderingContext.prototype.getExtension;
             WebGLRenderingContext.prototype.getExtension=function(name){
              if(name==='WEBGL_multi_draw')return null;
              return get.call(this,name)
             }""")
        p.goto(sys.argv[1])
        p.click('#openOptions')
        p.wait_for_selector('#antiAlias',state='attached')
        p.evaluate("""opt=>{
         const e=document.querySelector('#antiAlias');
         e.value=opt;e.dispatchEvent(new Event('input',{bubbles:true}));
        }""",option)
        p.click('#doneOptions')
        p.click('#zTab')
        p.click('#launch38')
        p.wait_for_url('**/play?room=*')
        p.fill('#name','LightQA')
        p.click('#joinform button')
        p.wait_for_function('!!state?.horde')
        result=p.evaluate("""opt=>{
         if(activeAA!==(opt==='auto'?'smooth':opt)||$('antiAlias').value!==opt)throw Error('preference lost');
         if(terrain.type!==gl.UNSIGNED_SHORT||!terrain.removed)throw Error('index packing');
         if(opt==='off'&&terrain.multi)throw Error('fallback');
         window.requestAnimationFrame=()=>0;
         canvas.width=512;canvas.height=288;
         cam={x:28,z:30,eye:1.62,yaw:Math.PI,pitch:.05};
         state.horde.wave.Power=true;state.horde.wave.Drop=null;poses.clear();
         drawAmbient=()=>{};
         let pixels=[];
         for(const value of [true,false,true]){
          $('lightWash').checked=value;
          drawWorld(0,1);drawPostFX(1);
          let buf=new Uint8Array(canvas.width*canvas.height*4);
          gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,buf);
          pixels.push(buf);
          if(gl.getError()||postFailed)throw Error('render error')
         }
         let diff=0,repeat=0;
         for(let j=0;j<pixels[0].length;j++){
          diff+=Math.abs(pixels[0][j]-pixels[1][j]);
          repeat+=Math.abs(pixels[0][j]-pixels[2][j])
         }
         if(diff<50000||repeat>diff*.01)throw Error('unstable lighting '+diff+' '+repeat);
         if(activeAA==='smooth'&&(!postFX?.target||directUnavailable))throw Error('missing direct scene target');
         if(opt==='auto'){
          $('quality').value='adaptive';
          scaler.scale=.85;drawWorld(0,2);if(sceneTarget)throw Error('filter budget');
          drawPostFX(2);
          canvas.width=640;canvas.height=360;
          scaler.scale=1;drawWorld(0,2);if(!sceneTarget)throw Error('recovery');
          drawPostFX(2);
          if(gl.getError()||postFailed)throw Error('resize');
          const old=gl.checkFramebufferStatus.bind(gl);
          gl.checkFramebufferStatus=()=>gl.FRAMEBUFFER_UNSUPPORTED;
          canvas.width=480;drawWorld(0,3);drawPostFX(3);
          gl.checkFramebufferStatus=old;
          if(!directUnavailable||!postFX||postFailed||gl.getError())throw Error('copy fallback')
         }
         if(opt!=='msaa'&&gl.getContextAttributes().antialias)throw Error('unexpected MSAA');
         return [activeAA,gl.getContextAttributes().antialias,terrain.groups.length,!!terrain.multi,diff,repeat]
        }""",option)
        print(result)
        assert not errors,errors
        p.close()
    b.close()

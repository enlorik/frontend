"""Exercise reusable theme without loading the benchmark or reference."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--no-sandbox'])
        page = browser.new_page(viewport={'width': 768, 'height': 900})
        # Serve only the three independent theme files via a synthetic origin.
        assets = {'/': ('demo.html', 'text/html'), '/glass.css': ('glass.css', 'text/css'), '/glass.js': ('glass.js', 'text/javascript')}
        def route(r):
            path = r.request.url.removeprefix('https://theme.test')
            if path not in assets:
                return r.abort()
            name, mime = assets[path]
            r.fulfill(body=(ROOT/'theme'/name).read_text(), content_type=mime)
        page.route('**/*', route)
        page.goto('https://theme.test/')
        page.wait_for_function("document.querySelector('article').style.getPropertyValue('--glass-paint').includes('radial-gradient')")
        for width in (320, 487, 913, 1280):
            page.set_viewport_size({'width':width,'height':900})
            page.evaluate("document.fonts.ready")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            for article in page.locator('article').all():
                box = article.bounding_box()
                assert box and box['x'] >= 0 and box['x'] + box['width'] <= width + 1
            page.get_by_role('button',name='Native control').focus()
            assert page.get_by_role('button',name='Native control').evaluate("(e)=>e===document.activeElement")
        control = page.get_by_role('button',name='Native control')
        assert control.evaluate("(e)=>getComputedStyle(e).borderTopColor") == 'rgba(255, 255, 255, 0.4)'
        assert control.evaluate("(e)=>getComputedStyle(e, '::after').pointerEvents") == 'none'
        assert control.evaluate("(e)=>getComputedStyle(e, '::after').borderTopLeftRadius") == '28px'
        # Geometry-relative illumination must remain decorative and below the rim stack.
        caustics = page.locator('.glass-caustic')
        assert caustics.count() == 3
        for caustic in caustics.all():
            assert caustic.get_attribute('aria-hidden') == 'true'
            assert caustic.evaluate("(e)=>getComputedStyle(e).pointerEvents") == 'none'
            assert caustic.evaluate("(e)=>getComputedStyle(e).position") == 'absolute'
            assert caustic.evaluate("(e)=>e.nextElementSibling.classList.contains('glass-occlusion')")
            assert '0px -2px 7px' in caustic.evaluate("(e)=>getComputedStyle(e).boxShadow")
        glints = page.locator('.glass-glint')
        assert glints.count() == 3
        for glint in glints.all():
            assert glint.evaluate("(e)=>getComputedStyle(e).pointerEvents") == 'none'
            assert glint.evaluate("(e)=>getComputedStyle(e).mixBlendMode") == 'screen'
            assert glint.evaluate("(e)=>getComputedStyle(e).padding") == '6px'
            assert glint.evaluate("(e)=>getComputedStyle(e).filter") == 'blur(0.9px)'
            assert glint.evaluate("(e)=>getComputedStyle(e).top") == '0px'
            # Chromium serializes one composite operator per mask layer.
            assert glint.evaluate("(e)=>getComputedStyle(e).maskComposite.split(',').map(s=>s.trim())") == ['exclude', 'exclude']
            assert glint.evaluate("(e)=>getComputedStyle(e).maskClip.split(',').map(s=>s.trim())") == ['content-box', 'border-box']
        occlusions = page.locator('.glass-occlusion')
        assert occlusions.count() == 3
        for occlusion in occlusions.all():
            assert occlusion.get_attribute('aria-hidden') == 'true'
            assert occlusion.evaluate("(e)=>getComputedStyle(e).pointerEvents") == 'none'
            assert occlusion.evaluate("(e)=>getComputedStyle(e).mixBlendMode") == 'multiply'
            assert occlusion.evaluate("(e)=>getComputedStyle(e).maskComposite.split(',').map(s=>s.trim())") == ['exclude', 'exclude']
            assert occlusion.evaluate("(e)=>getComputedStyle(e).maskClip.split(',').map(s=>s.trim())") == ['content-box', 'border-box']
            assert occlusion.evaluate("(e)=>getComputedStyle(e).padding") == '2px 3px 1px 2px'
            assert occlusion.evaluate("(e)=>getComputedStyle(e).filter") == 'blur(0.3px)'
            assert occlusion.evaluate("(e)=>e.nextElementSibling.classList.contains('glass-rim-depth')")
        # Both new annuli are optional, purely decorative and keep native controls clickable.
        for klass, blend in [('glass-rim-depth','multiply'),('glass-rim-channel','screen')]:
            layers = page.locator('.'+klass)
            assert layers.count() == 3
            for layer in layers.all():
                assert layer.get_attribute('aria-hidden') == 'true'
                assert layer.evaluate("(e)=>getComputedStyle(e).pointerEvents") == 'none'
                assert layer.evaluate("(e)=>getComputedStyle(e).mixBlendMode") == blend
                assert layer.evaluate("(e)=>getComputedStyle(e).maskComposite.split(',').map(s=>s.trim())") == ['exclude', 'exclude']
                assert layer.evaluate("(e)=>getComputedStyle(e).maskClip.split(',').map(s=>s.trim())") == ['content-box', 'border-box']
                assert layer.evaluate("(e)=>getComputedStyle(e).padding") == ('2px 0px 0.5px 2.5px' if klass == 'glass-rim-channel' else '0.5px 0px 2px 1px')
            assert layer.evaluate("(e)=>getComputedStyle(e).top") == ('1px' if klass == 'glass-rim-channel' else '3px')
        for channel in page.locator('.glass-rim-channel').all():
            assert channel.evaluate("(e)=>e.previousElementSibling.classList.contains('glass-rim-depth') && e.nextElementSibling.classList.contains('glass-glint')")
        # Reusable optical joints retain native layout and do not intercept interaction.
        for klass, height in [('glass-joint-recessed', 3), ('glass-joint-raised', 2)]:
            joint = page.locator('.'+klass)
            assert joint.count() == 1
            assert joint.get_attribute('aria-hidden') == 'true'
            assert joint.evaluate("(e)=>getComputedStyle(e).pointerEvents") == 'none'
            assert abs(joint.bounding_box()['height'] - height) < 0.1
            assert joint.evaluate("(e)=>getComputedStyle(e).backgroundImage.startsWith('linear-gradient(')")
        # Raised control edges preserve light on top and use material-specific absorption below.
        control_rims = page.evaluate("""() => {
            const parent = document.createElement('div');
            parent.innerHTML = '<div class="glass-selection"></div><div class="glass-knob"></div><div class="glass-rose"><div class="glass-knob"></div></div>';
            document.body.append(parent);
            const rims = Array.from(parent.querySelectorAll('.glass-selection,.glass-knob'), e => {
                const s = getComputedStyle(e);
                return [s.borderTopColor,s.borderLeftColor,s.borderBottomColor,s.borderRightColor];
            });
            parent.remove();
            return rims;
        }""")
        assert control_rims[0] == ['rgba(230, 250, 246, 0.74)', 'rgba(59, 114, 106, 0.4)', 'rgba(59, 114, 106, 0.6)', 'rgba(59, 114, 106, 0.12)']
        assert control_rims[1][2:] == ['rgba(91, 118, 108, 0.4)'] * 2
        assert control_rims[2][2:] == ['rgba(153, 111, 101, 0.4)'] * 2
        assert control_rims[1][:2] == control_rims[2][:2]
        # An inner reflection is decorative, and positioned relative to its selected segment.
        assert control.evaluate("(e)=>getComputedStyle(e,'::after').borderBottomColor") == 'rgba(255, 255, 255, 0.15)'
        assert control.evaluate("(e)=>getComputedStyle(e,'::after').borderRightColor") == 'rgba(255, 255, 255, 0.15)'
        lip = page.evaluate("""() => {
            const e = document.createElement('div');
            e.className = 'glass-selection';
            document.body.append(e);
            const s = getComputedStyle(e,'::after');
            const value = [getComputedStyle(e).position,s.position,s.pointerEvents,s.top,s.bottom,s.borderBottomColor,s.borderTopColor,s.borderBottomWidth];
            e.remove();
            return value;
        }""")
        assert lip == ['relative','absolute','none','1px','1px','rgba(255, 255, 255, 0.25)','rgba(0, 0, 0, 0)','1px']
        # Layout-independent modifiers retain native label and control behavior.
        details = page.evaluate("""() => {
            const p = document.createElement('div');
            p.innerHTML = '<div class="glass-control glass-segment-control"><button class="glass-segment-label-start">First</button><button class="glass-segment-label-end">Second</button></div><div class="glass-selection glass-segment-mint"></div><div class="glass-track"><div class="glass-knob glass-slider-thumb"></div></div><div class="glass-knob"></div>';
            document.body.append(p);
            const s = q => getComputedStyle(p.querySelector(q));
            const rim = getComputedStyle(p.querySelector('.glass-segment-control'), '::after');
            const out = {sizes: ['.glass-segment-label-start','.glass-segment-label-end'].map(q => [s(q).fontSize,s(q).fontWeight]), rim:[rim.borderTopColor,rim.borderLeftColor,rim.borderBottomColor,rim.pointerEvents], mint:s('.glass-segment-mint').boxShadow,track:s('.glass-track').boxShadow,thumb:s('.glass-slider-thumb').boxShadow,knob:s('.glass-knob:not(.glass-slider-thumb)').boxShadow};
            p.remove();
            return out;
        }""")
        assert details['sizes'] == [['17px','300'],['19px','300']]
        assert details['rim'] == ['rgba(255, 255, 255, 0.45)','rgba(255, 255, 255, 0.45)','rgba(255, 255, 255, 0.15)','none']
        assert '9.25px 19px 28.5px' in details['mint']
        assert '0px 2px 5px' in details['track']
        assert '8.25px 17px 15px' in details['thumb']
        assert '8.25px 17px 15px' not in details['knob']
        # Control modifiers must retain directional rims, state colors and native focus.
        remaining = page.evaluate("""() => {
            const p = document.createElement('div');
            p.innerHTML = '<div class="glass-control glass-tabs"><button class="glass-tab-label" aria-selected="true">A</button></div><div class="glass-control glass-options"><button class="glass-option-label">B</button></div><div class="glass-control glass-switch"><button class="glass-switch-label">C</button></div><div class="glass-control glass-switch glass-rose"><button class="glass-switch-label glass-rose-label">D</button><div class="glass-knob"></div></div><div class="glass-knob plain"></div>';
            document.body.append(p);
            const s = q => getComputedStyle(p.querySelector(q));
            const rim = q => { const r = getComputedStyle(p.querySelector(q),'::after'); return [r.top,r.borderTopColor,r.borderBottomColor,r.pointerEvents]; };
            const tab = p.querySelector('.glass-tab-label');
            const active = s('.glass-tab-label').color;
            tab.setAttribute('aria-selected','false');
            const inactive = s('.glass-tab-label').color;
            tab.focus();
            const out = {fonts:['.glass-tab-label','.glass-option-label','.glass-switch-label','.glass-rose-label'].map(q => [s(q).fontSize,s(q).fontWeight]),active,inactive,focus:document.activeElement===tab,rims:['.glass-tabs','.glass-options','.glass-switch:not(.glass-rose)','.glass-switch.glass-rose'].map(rim),warm:s('.glass-rose .glass-knob').boxShadow,plain:s('.plain').boxShadow};
            p.remove();
            return out;
        }""")
        assert remaining['fonts'] == [['19px','300'],['20px','400'],['20px','400'],['20px','300']]
        assert remaining['active'] == 'rgb(56, 125, 112)'
        assert remaining['inactive'] == 'rgb(51, 51, 51)'
        assert remaining['focus']
        assert remaining['rims'] == [['2px','rgba(255, 255, 255, 0.2)','rgba(255, 255, 255, 0.45)','none'],['3px','rgba(255, 255, 255, 0.45)','rgba(255, 255, 255, 0.15)','none'],['2px','rgba(255, 255, 255, 0.7)','rgba(255, 255, 255, 0.15)','none'],['3px','rgba(255, 255, 255, 0.2)','rgba(255, 255, 255, 0.15)','none']]
        assert '6px 8px 7px' in remaining['warm']
        assert '6px 8px 7px' not in remaining['plain']
        # Reusable material modifiers affect cast-shadow pigment, not native text layout.
        material = page.evaluate("""() => {
            const p = document.createElement('div');
            p.style.width = '200px';
            p.innerHTML = '<article class="glass-surface"><p class="glass-copy glass-text">A paragraph should wrap naturally without screenshot-specific transforms.</p><button>Native</button></article><article class="glass-surface glass-rose"></article><article class="glass-surface glass-rose-mint"></article>';
            document.body.append(p);
            const surfaces = [...p.querySelectorAll('article')].map(e => {
                const s = getComputedStyle(e);
                return [s.getPropertyValue('--shade-rgb').trim(), s.boxShadow];
            });
            const e = p.querySelector('p'), s = getComputedStyle(e);
            const copy = [s.fontSize,s.fontWeight,s.lineHeight,s.position,s.transform,e.scrollWidth<=e.clientWidth];
            const button = p.querySelector('button');
            button.focus();
            const focus = document.activeElement===button;
            p.remove();
            return {surfaces,copy,focus};
        }""")
        assert [s[0] for s in material['surfaces']] == ['88,124,106','130,75,69','111,59,42']
        assert all('13px 20px 7.5px 0px' in s[1] and '26px 31px 23.5px 0px' in s[1] for s in material['surfaces'])
        assert material['copy'] == ['15.5px','300','21.7px','static','none',True]
        assert material['focus']
        # The edge renderer follows geometry, not a stored raster or fixed card dimensions.
        assert page.locator('canvas.glass-profile').count() == 3
        for canvas in page.locator('canvas.glass-profile').all():
            assert canvas.evaluate("""c => {
                const e=c.parentElement,ctx=c.getContext('2d');
                // Count only the surface's own overlay, not nested control optics.
                return e.querySelectorAll(':scope > canvas').length===1 &&
                    c.getAttribute('aria-hidden')==='true' &&
                    getComputedStyle(c).pointerEvents==='none' &&
                    c.width===e.offsetWidth+16 && c.height===e.offsetHeight+16 &&
                    ctx.getImageData(c.width>>1,c.height>>1,1,1).data[3]===0 &&
                    ctx.getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3 && v>0);
            }""")
        profile = page.evaluate("""async () => {
            const {mountOpticalProfile} = await import('/glass.js');
            const a=document.createElement('article');
            a.className='glass-surface';
            Object.assign(a.style,{width:'137px',height:'251px',minHeight:'0',padding:'0',borderRadius:'23px'});
            document.body.append(a);
            const dispose=mountOpticalProfile(a);
            const c=a.querySelector('canvas'),start=[c.width,c.height];
            a.style.width='173px';
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            const resized=[c.width,c.height];
            dispose();
            const removed=!a.querySelector('canvas');
            a.remove();
            return {start,resized,removed};
        }""")
        assert profile == {'start':[153,267],'resized':[189,267],'removed':True}
        control_optics = page.evaluate("""async () => {
            const {paintControlOptics} = await import('/glass.js');
            const b=document.createElement('button');b.className='glass-control';
            b.textContent='Reusable control';
            Object.assign(b.style,{width:'137px',height:'55px'});
            document.body.append(b);
            const dispose=paintControlOptics(b,{warm:true});
            const c=b.querySelector('canvas'),start=c.width;
            const transparent=c.getContext('2d').getImageData(c.width>>1,c.height>>1,1,1).data[3]===0;
            const pointer=getComputedStyle(c).pointerEvents==='none';
            b.focus();const focus=document.activeElement===b;
            b.style.width='173px';
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            const resized=c.width;
            dispose();const removed=!b.querySelector('canvas');
            b.remove();return {transparent,pointer,focus,removed,delta:resized-start};
        }""")
        assert control_optics == {'transparent':True,'pointer':True,'focus':True,'removed':True,'delta':36}
        assert control.locator('canvas.glass-control-profile').count() == 1
        surface = page.evaluate("""async () => {
            const {mountGlassSurface} = await import('/glass.js');
            const a=document.createElement('article');
            a.className='glass-surface';
            Object.assign(a.style,{width:'137px',height:'251px',minHeight:'0',padding:'0'});
            const child=document.createElement('button');child.textContent='Kept content';a.append(child);
            document.body.append(a);
            const first=mountGlassSurface(a),second=mountGlassSurface(a);
            const one=first===second && a.querySelectorAll('canvas').length===1 &&
                a.querySelectorAll(':scope > span[aria-hidden="true"]').length===5 &&
                a.children[5]===child;
            child.focus();const focus=document.activeElement===child;
            first();const removed=a.children.length===1 && a.firstChild===child;
            const third=mountGlassSurface(a);first();
            const remount=third!==first && a.querySelectorAll('canvas').length===1;
            third();a.remove();
            return {one,focus,removed,remount};
        }""")
        assert surface == {'one':True,'focus':True,'removed':True,'remount':True}
        stacking = page.evaluate("""() => {
            const track=document.createElement('div');track.className='glass-track';
            const thumb=document.createElement('span');thumb.className='glass-knob glass-slider-thumb';
            track.append(thumb);document.body.append(track);
            const z=getComputedStyle(thumb).zIndex;track.remove();return z;
        }""")
        assert stacking == '3'
        result = page.evaluate("""async () => {
            const {paint,pigment} = await import('/glass.js');
            const a = document.createElement('article');
            a.className = 'glass-surface';
            a.style.width = '137px';
            a.style.height = '251px';
            document.body.append(a);
            paint(a,{lobes:[{x:.2,y:.8,sx:.15,sy:.42,rgb:[120,150,180],alpha:.4}]});
            let rejects = false;
            try { pigment({sx:0}); } catch(e) { rejects = e instanceof RangeError; }
            return {rejects, gradient:getComputedStyle(a).backgroundImage, width:a.offsetWidth,height:a.offsetHeight};
        }""")
        assert result['rejects'] and 'radial-gradient' in result['gradient']
        assert result['width']==137 and result['height']==251
        browser.close()
        print('Reusable theme: four unseen viewport widths, native focus, new geometry, custom pigment and invalid-input guard passed.')
if __name__ == '__main__':
    main()

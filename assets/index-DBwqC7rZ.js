(function(){const t=document.createElement("link").relList;if(t&&t.supports&&t.supports("modulepreload"))return;for(const r of document.querySelectorAll('link[rel="modulepreload"]'))o(r);new MutationObserver(r=>{for(const i of r)if(i.type==="childList")for(const l of i.addedNodes)l.tagName==="LINK"&&l.rel==="modulepreload"&&o(l)}).observe(document,{childList:!0,subtree:!0});function n(r){const i={};return r.integrity&&(i.integrity=r.integrity),r.referrerPolicy&&(i.referrerPolicy=r.referrerPolicy),r.crossOrigin==="use-credentials"?i.credentials="include":r.crossOrigin==="anonymous"?i.credentials="omit":i.credentials="same-origin",i}function o(r){if(r.ep)return;r.ep=!0;const i=n(r);fetch(r.href,i)}})();const Jn="/tmp/mcp_in.json",dt="/tmp/mcp_out.json",St="/tmp/mcp_ctl.json",Yt="/tmp/mcp_status.json";function Sn(e,t){if(!e||!t)return{error:"URL and token are required"};let n;try{n=new URL(e)}catch{return{error:"invalid URL"}}return!(n.protocol==="ws:"&&(n.hostname==="127.0.0.1"||n.hostname==="localhost"))&&n.protocol!=="wss:"?{error:"only ws://localhost or wss:// allowed"}:{url:n.toString(),token:t}}function Zn(e){const t=Sn(e.get("mcp"),e.get("mcptoken"));return t.error?(e.get("mcp")&&console.warn("MCP: "+t.error),null):t}const Pn=String.raw`
import bpy, os, json, io, contextlib, traceback
_IN, _OUT = '/tmp/mcp_in.json', '/tmp/mcp_out.json'
_ns = {'bpy': bpy, '__name__': 'mcp_exec'}
def _obj_info(o):
    d = {'name': o.name, 'type': o.type, 'location': list(o.location), 'rotation_euler': list(o.rotation_euler),
         'scale': list(o.scale), 'dimensions': list(o.dimensions), 'visible': o.visible_get(),
         'parent': o.parent.name if o.parent else None,
         'materials': [s.material.name for s in o.material_slots if s.material]}
    if o.type == 'MESH':
        m = o.data
        d['mesh'] = {'vertices': len(m.vertices), 'edges': len(m.edges), 'polygons': len(m.polygons)}
    return d
def _handle(cmd, p):
    if cmd == 'get_scene_info':
        sc = bpy.context.scene
        return {'name': sc.name, 'frame': sc.frame_current, 'object_count': len(sc.objects),
                'active_object': bpy.context.view_layer.objects.active.name if bpy.context.view_layer.objects.active else None,
                'objects': [{'name': o.name, 'type': o.type, 'location': [round(v, 3) for v in o.location]} for o in list(sc.objects)[:50]]}
    if cmd == 'get_object_info':
        o = bpy.data.objects.get(p['name'])
        if o is None: raise ValueError('Object not found: ' + p['name'])
        return _obj_info(o)
    if cmd == 'execute_blender_code':
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            exec(p['code'], _ns)
        return buf.getvalue()
    raise ValueError('unknown command ' + cmd)
def _mcp_tick():
    if os.path.exists(_IN):
        try:
            with open(_IN) as f: req = json.load(f)
            os.remove(_IN)
            try: res = {'result': _handle(req['cmd'], req.get('params') or {})}
            except Exception: res = {'error': traceback.format_exc(limit=3)}
            with open(_OUT + '.tmp', 'w') as f: json.dump(res, f)
            os.replace(_OUT + '.tmp', _OUT)
        except Exception as e: print('MCP tick error', e)
    return 0.15
`,Qn=String.raw`
bpy.app.timers.register(_mcp_tick, first_interval=1.0, persistent=True)
print('MCP python ready')
`,eo=String.raw`bl_info = {"name": "Blender Web MCP", "author": "blender-wasm", "version": (0, 1, 0), "blender": (5, 0, 0),
            "category": "System", "description": "Let an AI client (Claude etc.) drive this browser Blender through a local relay"}
`,to=String.raw`
_CTL, _ST = '/tmp/mcp_ctl.json', '/tmp/mcp_status.json'
def _status():
    try:
        with open(_ST) as f: return json.load(f)
    except Exception: return {'state': 'off', 'msg': ''}
def _send(d):
    with open(_CTL + '.tmp', 'w') as f: json.dump(d, f)
    os.replace(_CTL + '.tmp', _CTL)
class WebMCPPrefs(bpy.types.AddonPreferences):
    bl_idname = __name__
    url: bpy.props.StringProperty(name='Relay URL', default='ws://127.0.0.1:8765')
    token: bpy.props.StringProperty(name='Token', subtype='PASSWORD')
    def draw(self, context):
        l = self.layout; st = _status()
        l.prop(self, 'url'); l.prop(self, 'token')
        row = l.row(); row.operator('webmcp.connect', icon='LINKED'); row.operator('webmcp.disconnect', icon='UNLINKED')
        l.label(text='Status: ' + st.get('state', 'off') + ((' - ' + st['msg']) if st.get('msg') else ''))
        b = l.box()
        b.label(text='1. On your PC run:  node mcp/relay.mjs  (prints the URL and a token)')
        b.label(text='2. Paste URL + token here and press Connect (only ws://localhost or wss:// is allowed)')
        b.label(text='3. Add the relay as an MCP server in your AI client')
        b.label(text='Warning: the AI client can run any Python in this Blender. Keep the token secret.', icon='ERROR')
class WEBMCP_OT_connect(bpy.types.Operator):
    bl_idname = 'webmcp.connect'; bl_label = 'Connect'
    def execute(self, context):
        p = context.preferences.addons[__name__].preferences
        _send({'action': 'connect', 'url': p.url, 'token': p.token})
        return {'FINISHED'}
class WEBMCP_OT_disconnect(bpy.types.Operator):
    bl_idname = 'webmcp.disconnect'; bl_label = 'Disconnect'
    def execute(self, context):
        _send({'action': 'disconnect'})
        return {'FINISHED'}
_last = [None]
def _ui_tick():
    st = _status()
    if st != _last[0]:
        _last[0] = st
        for w in bpy.context.window_manager.windows:
            for a in w.screen.areas: a.tag_redraw()
    return 1.0
_classes = (WebMCPPrefs, WEBMCP_OT_connect, WEBMCP_OT_disconnect)
def register():
    for c in _classes: bpy.utils.register_class(c)
    bpy.app.timers.register(_mcp_tick, first_interval=1.0, persistent=True)
    bpy.app.timers.register(_ui_tick, first_interval=1.0, persistent=True)
def unregister():
    try: _send({'action': 'disconnect'})
    except Exception: pass
    for f in (_mcp_tick, _ui_tick):
        if bpy.app.timers.is_registered(f): bpy.app.timers.unregister(f)
    for c in reversed(_classes): bpy.utils.unregister_class(c)
`,no="blender_web_mcp.py",oo=`import bpy, os, json, sys
try:
    _d = bpy.utils.user_resource('SCRIPTS', path='addons', create=True)
    with open(os.path.join(_d, ${JSON.stringify(no)}), 'w') as _f: _f.write(json.loads(${JSON.stringify(JSON.stringify(eo+Pn+to))}))
    if _d not in sys.path: sys.path.append(_d)
except Exception as _e: print('MCP add-on install failed', _e)
`;function ao(e){return[...e?["--python-expr",Pn+Qn]:[],"--python-expr",oo]}function ro(e,t,n){const o=()=>window.Module&&window.Module.FS;let r=Promise.resolve();const i=x=>new Promise(L=>setTimeout(L,x)),l=async(x,L)=>{const U=o();try{U.unlink(dt)}catch{}U.writeFile(Jn,JSON.stringify({cmd:x,params:L}));for(let K=0;K<400;K++)if(await i(150),U.analyzePath(dt).exists){const ae=JSON.parse(new TextDecoder().decode(U.readFile(dt)));if(U.unlink(dt),ae.error)throw new Error(ae.error);return ae.result}throw new Error("Blender Python did not answer")},u=x=>new Promise((L,U)=>requestAnimationFrame(async()=>{try{const K=await createImageBitmap(t),ae=Math.min(1,x/Math.max(K.width,K.height)),te=document.createElement("canvas");te.width=Math.round(K.width*ae),te.height=Math.round(K.height*ae),te.getContext("2d").drawImage(K,0,0,te.width,te.height),L({png_base64:te.toDataURL("image/png").split(",")[1],width:te.width,height:te.height})}catch(K){U(K)}}));let h=null,d=null,p=null;const _=(x,L="")=>{try{try{o().unlink(Yt)}catch{}o().writeFile(Yt,JSON.stringify({state:x,msg:L}))}catch{}},y=()=>{if(!h)return;_("connecting");const x=new WebSocket(h.url+(h.url.includes("?")?"&":"?")+"token="+encodeURIComponent(h.token));d=x,x.onopen=()=>{_("connected"),n("MCP: connected to relay")},x.onerror=()=>{d===x&&_("error","relay not reachable or wrong token (retrying)")},x.onclose=()=>{d===x&&(d=null,h&&(p=setTimeout(y,3e3)))},x.onmessage=L=>{const U=JSON.parse(L.data);r=r.then(async()=>{try{const K=U.cmd==="get_viewport_screenshot"?await u(U.params.max_size):await l(U.cmd,U.params);x.send(JSON.stringify({id:U.id,result:K}))}catch(K){x.send(JSON.stringify({id:U.id,error:String(K.message||K)}))}})}},E=()=>{h=null,clearTimeout(p);const x=d;if(d=null,x)try{x.close()}catch{}_("off")},D=x=>{E(),h=x,y()};return setInterval(()=>{const x=o();if(!x||!x.analyzePath(St).exists)return;let L;try{L=JSON.parse(new TextDecoder().decode(x.readFile(St))),x.unlink(St)}catch{return}if(L.action==="disconnect")E();else if(L.action==="connect"){const U=Sn(L.url,L.token);U.error?(E(),_("error",U.error)):D(U)}},500),e&&D(e),{connect:D,disconnect:E}}const Jt=350,Zt=8,so=500,io=6,Qt=10,co=60,lo=120,po=210;function uo(e){const t=new URLSearchParams(location.search),n={shift:!1,ctrl:!1,alt:!1};let o=()=>{};const r=new Map;window.__touchDebug=()=>({mode:m,pointers:[...r.keys()],modalArmed:u});let i="mouse";for(const a of["pointerdown","pointermove"])addEventListener(a,s=>{i=s.pointerType,s.pointerType!=="mouse"&&document.pointerLockElement&&document.exitPointerLock()},!0);const l=Element.prototype.requestPointerLock;l&&(Element.prototype.requestPointerLock=function(...a){if(i==="mouse")try{const s=l.apply(this,a);return s&&s.catch&&s.catch(()=>{}),s}catch{return}});let u=!1,h=!1,d=1,p=!1;window.addEventListener("keydown",a=>{!a.isTrusted||a.ctrlKey||a.metaKey||a.altKey||(a.code==="Escape"||a.code==="Enter"?p=!1:/^Key[FGRSE]$/.test(a.code)&&!/^(INPUT|TEXTAREA)$/.test(a.target.tagName||"")&&(p=!0))},!0);let _=0,y=0;e.addEventListener("mousemove",a=>{a.isTrusted&&(_=a.clientX,y=a.clientY)},!0);let E=!1,D=null;const x=t.has("movecap")?+t.get("movecap"):33;let L=null,U=0,K=0;const ae=()=>{if(U=0,!L)return;const a=L;L=null,K=performance.now(),O("mousemove",a.x,a.y,0,a.buttons,{},!0)},te=(a,s,c)=>{if(!x){O("mousemove",a,s,0,c);return}L={x:a,y:s,buttons:c},U||(U=setTimeout(ae,Math.max(0,x-(performance.now()-K))))};let me=null,ye=0;const Se=()=>{clearTimeout(ye),ye=0;const a=me;me=null,a&&O("mousemove",a.x,a.y,0,a.buttons,{},!1,!0)},O=(a,s,c,b,T,g={},I=!1,Y=!1)=>{if(L&&!I&&(clearTimeout(U),U=0,a==="mousemove"?L=null:ae()),ye&&!Y){if(a==="mousemove"){me={x:s,y:c,buttons:T};return}Se()}_=s,y=c,e.dispatchEvent(new MouseEvent(a,{bubbles:!0,cancelable:!0,view:window,clientX:s,clientY:c,button:b,buttons:T,shiftKey:!E&&n.shift||!!g.shift,ctrlKey:!E&&n.ctrl||!!g.ctrl,altKey:!E&&n.alt}))},he=(a,s,c)=>{O("mousemove",a,s,0,0),setTimeout(()=>O("mousedown",a,s,c,1<<c),20),setTimeout(()=>O("mouseup",a,s,c,0),90)},fe=(a,s)=>{const c=window.Module&&window.Module._blender_web_pen;c&&c(a?1:0,a&&s.pressure||0,(s.tiltX||0)/90,(s.tiltY||0)/90)},be=(a,s)=>{const c=window.Module;if(!c||!c._blender_web_viewport_rects||!c.HEAPU8)return!0;const b=new Int32Array(c.HEAPU8.buffer,c._blender_web_viewport_rects(),33),T=b[0];if(T===0)return!0;if(c._blender_web_viewport_holes){const g=new Int32Array(c.HEAPU8.buffer,c._blender_web_viewport_holes(),33);for(let I=0;I<g[0];I++)if(a>=g[1+4*I]&&s>=g[2+4*I]&&a<=g[3+4*I]&&s<=g[4+4*I])return!1}for(let g=0;g<T;g++)if(a>=b[1+4*g]&&s>=b[2+4*g]&&a<=b[3+4*g]&&s<=b[4+4*g])return!0;return!1};let f="view",m="idle",M=0,k=!1,S=null;const Pe=()=>{const a=[...r.values()];return{x:a.reduce((s,c)=>s+c.x,0)/a.length,y:a.reduce((s,c)=>s+c.y,0)/a.length}},W=()=>{const[a,s]=[...r.values()];return Math.hypot(a.x-s.x,a.y-s.y)},at=()=>{if(S&&S.kind){const a=S.kind==="zoom"?{ctrl:!0}:{shift:f==="view"};O("mouseup",S.ax,S.ay,1,0,a),O("mousemove",S.ax,S.ay,0,0)}S=null};e.addEventListener("pointerdown",a=>{if(a.pointerType==="mouse")return;if(a.preventDefault(),e.setPointerCapture(a.pointerId),r.set(a.pointerId,{x:a.clientX,y:a.clientY,type:a.pointerType,x0:a.clientX,y0:a.clientY,t0:performance.now()}),a.pointerType==="pen"&&(p||u)&&!h&&be(a.clientX,a.clientY)){m="penmodal",fe(!0,a),O("mousemove",a.clientX,a.clientY,0,0);return}if(a.pointerType==="pen"){m="pen",fe(!0,a),O("mousemove",a.clientX,a.clientY,0,0),O("mousedown",a.clientX,a.clientY,a.button>0?a.button:0,1<<(a.button>0?a.button:0));return}const s=[...r.values()].filter(c=>c.type==="touch");if(s.length===1&&m==="idle"&&u&&be(a.clientX,a.clientY)){m="pad",E=!0,D={bx:_,by:y,px:a.clientX,py:a.clientY,down:!1},h&&(O("mousemove",_,y,0,0),D.down=!0,setTimeout(()=>{m==="pad"&&O("mousedown",_,y,0,1)},20));return}if(s.length===1&&m==="idle")m="pending",k=!1,f=be(a.clientX,a.clientY)?"view":"ui",f==="view"&&(O("mousemove",a.clientX,a.clientY,0,0),setTimeout(()=>{m==="pending"&&O("mousemove",a.clientX,a.clientY,0,0)},35)),clearTimeout(M),M=setTimeout(()=>{const c=[...r.values()][0];m==="pending"&&c&&(k=!0,he(c.x,c.y,2))},so);else if(s.length===2&&(m==="pending"||m==="orbit"||m==="uidrag")){if(clearTimeout(M),m==="orbit"||m==="uidrag"){const b=[...r.values()][0];O("mouseup",b.x,b.y,m==="uidrag"?0:1,0,{})}const c=Pe();f=be(c.x,c.y)?"view":"ui",S={d0:W(),cx0:c.x,cy0:c.y,kind:null,ax:c.x,ay:c.y,dragY:c.y},m="two"}else s.length>=3&&(clearTimeout(M),m==="two"&&at(),m="ignore")},{passive:!1}),e.addEventListener("pointermove",a=>{if(a.pointerType==="mouse")return;a.preventDefault();const s=r.get(a.pointerId);if(a.pointerType==="pen"){s&&(s.x=a.clientX,s.y=a.clientY),fe(m==="pen"||m==="penmodal",a),O("mousemove",a.clientX,a.clientY,0,m==="pen"?1:0);return}if(s){if(s.x=a.clientX,s.y=a.clientY,m==="pad"){te(D.bx+(s.x-D.px),D.by+(s.y-D.py),D.down?1:0);return}if(m==="pending"){if(Math.hypot(s.x-s.x0,s.y-s.y0)>io&&(f!=="view"||performance.now()-s.t0>=80)){clearTimeout(M);const c=f==="view"&&window.Module&&window.Module._blender_web_gizmo_hot&&window.Module._blender_web_gizmo_hot()===1,b=f==="ui"||c;m=b?"uidrag":"orbit",O("mousemove",s.x0,s.y0,0,0),O("mousedown",s.x0,s.y0,b?0:1,b?1:4),ye=setTimeout(Se,co),O("mousemove",s.x,s.y,0,b?1:4)}}else if(m==="orbit")O("mousemove",s.x,s.y,0,4);else if(m==="uidrag")O("mousemove",s.x,s.y,0,1);else if(m==="two"&&S&&r.size===2){const c=Pe(),b=W();if(S.kind)if(S.kind==="zoom"){const T=Math.log(b/S.d0),g=S.ay-(T>0?lo:po)*T;O("mousemove",S.ax,g,0,4,{ctrl:!0})}else O("mousemove",c.x,c.y,0,4,{shift:f==="view"});else{const T=Math.abs(b-S.d0),g=Math.hypot(c.x-S.cx0,c.y-S.cy0);if(T>Qt||g>Qt){S.kind=T>g?"zoom":"pan",S.ax=c.x,S.ay=c.y,S.dragY=c.y,S.d0=b,S.cx0=c.x,S.cy0=c.y;const I=S.kind==="zoom"?{ctrl:!0}:{shift:f==="view"};O("mousemove",c.x,c.y,0,0,I),O("mousedown",c.x,c.y,1,4,I)}}}}},{passive:!1});const Re=a=>{if(a.pointerType==="mouse")return;a.preventDefault();const s=r.get(a.pointerId);r.delete(a.pointerId);try{e.releasePointerCapture(a.pointerId)}catch{}if(a.pointerType==="pen"){if(m==="penmodal"){const c=s?s.x:a.clientX,b=s?s.y:a.clientY;fe(!1,a),he(c,b,0),p=!1,u=!1,h=!1,o(),m=r.size?"ignore":"idle"}else m==="pen"&&(O("mouseup",s?s.x:a.clientX,s?s.y:a.clientY,0,0),fe(!1,a),m=r.size?"ignore":"idle");return}m==="pad"&&D&&D.down?(O("mouseup",_,y,0,0),u=!1,h=!1,o(),m="idle",setTimeout(()=>{m!=="pad"&&(E=!1)},150)):m==="pad"?(s&&performance.now()-s.t0<Jt&&Math.hypot(s.x-s.x0,s.y-s.y0)<Zt&&(he(_,y,0),--d<=0&&(u=!1,o())),m="idle",setTimeout(()=>{m!=="pad"&&(E=!1)},150)):m==="pending"?(clearTimeout(M),s&&!k&&performance.now()-s.t0<Jt&&Math.hypot(s.x-s.x0,s.y-s.y0)<Zt&&he(s.x0,s.y0,0),m="idle"):m==="orbit"?(O("mouseup",s?s.x:a.clientX,s?s.y:a.clientY,1,0),m="idle"):m==="uidrag"?(O("mouseup",s?s.x:a.clientX,s?s.y:a.clientY,0,0),m="idle"):m==="two"?(at(),m=r.size?"ignore":"idle"):r.size===0&&(m="idle"),r.size===0&&(m="idle")};e.addEventListener("pointerup",Re,{passive:!1}),e.addEventListener("pointercancel",Re,{passive:!1});for(const a of["touchstart","touchmove","touchend","touchcancel"])e.addEventListener(a,s=>s.preventDefault(),{passive:!1});const Et={" ":"Space","-":"Minus",_:"Minus","=":"Equal","+":"Equal","[":"BracketLeft","{":"BracketLeft","]":"BracketRight","}":"BracketRight","\\":"Backslash","|":"Backslash",";":"Semicolon",":":"Semicolon","'":"Quote",'"':"Quote","`":"Backquote","~":"Backquote",",":"Comma","<":"Comma",".":"Period",">":"Period","/":"Slash","?":"Slash"},Oe={Tab:"Tab",Enter:"Enter",Escape:"Escape",Backspace:"Backspace",Delete:"Delete",ArrowLeft:"ArrowLeft",ArrowRight:"ArrowRight",ArrowUp:"ArrowUp",ArrowDown:"ArrowDown",Home:"Home",End:"End"},je={"!":"1","@":"2","#":"3",$:"4","%":"5","^":"6","&":"7","*":"8","(":"9",")":"0"},rt=a=>Oe[a]?Oe[a]:a.length!==1?"":/[a-z]/i.test(a)?"Key"+a.toUpperCase():/[0-9]/.test(a)?"Digit"+a:je[a]?"Digit"+je[a]:Et[a]||"",ge=a=>{if(a.code||a.__fixed||!a.key)return;const s=rt(a.key);if(!s)return;a.stopImmediatePropagation(),a.preventDefault();const c=new KeyboardEvent(a.type,{code:s,key:a.key,bubbles:!0,cancelable:!0,repeat:a.repeat,shiftKey:a.shiftKey,ctrlKey:a.ctrlKey,altKey:a.altKey});c.__fixed=!0,window.dispatchEvent(c)};window.addEventListener("keydown",ge,!0),window.addEventListener("keyup",ge,!0),window.__touchCodeFromKey=rt;const _e=[],Fe=()=>{let a=document.getElementById("kbd-input");a||(a=document.createElement("input"),a.id="kbd-input",a.type="text",a.autocapitalize="off",a.autocomplete="off",a.autocorrect="off",a.spellcheck=!1,a.style.cssText="position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:.01;font-size:16px;border:0;padding:0;z-index:95",document.body.appendChild(a),window.addEventListener("keydown",s=>{document.activeElement===a&&s.key&&[...s.key].length===1&&_e.push(s.key)},!0),a.addEventListener("input",s=>{const c=(s.inputType==="insertText"||s.inputType==="insertReplacementText")&&s.data||"";for(const b of c){const T=_e.indexOf(b);if(T>=0){_e.splice(0,T+1);continue}for(const g of["keydown","keyup"])window.dispatchEvent(new KeyboardEvent(g,{key:b,code:"",bubbles:!0,cancelable:!0}))}_e.length=0,a.value=""})),a.focus({preventScroll:!0})};let re=!1;const ve=()=>{const a=window.Module,s=a&&(a.calledRun||window.__rtInit)&&a._blender_web_text_editing;return s?s()===1:!1},st=()=>{const a=performance.now(),s=()=>{const c=ve();if(c&&!re)re=!0,Fe();else if(!c&&re){re=!1;const b=document.getElementById("kbd-input");b&&b.blur()}performance.now()-a<950&&setTimeout(s,40)};setTimeout(s,40)};window.__touchTextEditing=ve,e.addEventListener("pointerup",a=>{a.pointerType!=="mouse"&&!t.get("autokbd")?.startsWith("0")&&st()},!0);const Le=()=>{if(document.hidden||re||window.Module&&ve())return;const a=document.activeElement;if(!(a===e||a&&a!==document.body&&a.id!=="kbd-input"&&/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(a.tagName))){a&&a.id==="kbd-input"&&a.blur();try{e.focus({preventScroll:!0})}catch{}}};document.addEventListener("visibilitychange",()=>{document.hidden||setTimeout(Le,50)}),window.addEventListener("pageshow",()=>setTimeout(Le,50)),window.addEventListener("focus",()=>setTimeout(Le,50)),e.addEventListener("pointerdown",()=>setTimeout(Le,0),!0),setInterval(()=>{if(re&&!ve()){re=!1;const a=document.getElementById("kbd-input");a&&a.blur()}},500);const w=(a,s,c,b)=>{let T=[];try{T=a.readdir(s)}catch{return}for(const g of T){if(g==="."||g==="..")continue;const I=(s==="/"?"":s)+"/"+g;let Y;try{Y=a.stat(I)}catch{continue}(Y.mode&61440)===16384?c>0&&w(a,I,c-1,b):/(\.index\.json$|\/\.)/.test(I)||b.push({path:I,size:Y.size,mtime:Y.mtime})}},v=()=>{const a=window.Module;if(!a||!a.FS)return;const s=document.createElement("div");s.style.cssText="position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.6);font:15px system-ui,sans-serif;color:#ddd";const c=document.createElement("div");c.style.cssText="width:560px;max-width:92vw;max-height:80vh;overflow:auto;padding:18px;border-radius:12px;background:#1c1c1c;border:1px solid #555",s.appendChild(c);const b=()=>{const T=[];for(const ne of["/uploads","/opfs/home","/home","/tmp","/exports"])w(a.FS,ne,4,T);T.sort((ne,Ge)=>Ge.mtime-ne.mtime),c.innerHTML="<div style='font-size:18px;font-weight:600;margin-bottom:10px'>Soubory</div><div style='color:#aaa;margin-bottom:12px;line-height:1.4'>Nahraj soubory pro File ▸ Import (jsou v /uploads) a stáhni to, co Blender uložil/exportoval.</div>";const g=document.createElement("button");g.textContent="⬆ Nahrát soubory…",g.style.cssText="padding:10px 16px;border:0;border-radius:8px;background:#e87d0d;color:#111;font:600 15px system-ui;margin-right:8px";const I=document.createElement("input");I.type="file",I.multiple=!0,I.style.display="none",g.onclick=()=>I.click(),I.onchange=async()=>{try{a.FS.mkdir("/uploads")}catch{}for(const ne of I.files)a.FS.writeFile("/uploads/"+ne.name,new Uint8Array(await ne.arrayBuffer()));b()};const Y=document.createElement("button");Y.textContent="Zavřít",Y.style.cssText="padding:10px 16px;border:0;border-radius:8px;background:#333;color:#ddd;font:15px system-ui",Y.onclick=()=>s.remove(),c.append(g,I,Y);const We=document.createElement("div");We.style.marginTop="14px",T.length||(We.innerHTML="<div style='color:#888'>Zatím žádné soubory (ulož/exportuj něco v Blenderu).</div>");for(const ne of T){const Ge=document.createElement("div");Ge.style.cssText="display:flex;align-items:center;gap:10px;padding:6px 0;border-top:1px solid #333";const Tt=document.createElement("div");Tt.style.cssText="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap",Tt.textContent=ne.path+"  ("+(ne.size/1024).toFixed(0)+" KB)";const lt=document.createElement("button");lt.textContent="⬇",lt.style.cssText="padding:6px 14px;border:0;border-radius:6px;background:#2a6fd6;color:#fff;font:15px system-ui",lt.onclick=()=>{const Yn=a.FS.readFile(ne.path),He=document.createElement("a");He.href=URL.createObjectURL(new Blob([Yn],{type:"application/octet-stream"})),He.download=ne.path.split("/").pop(),document.body.appendChild(He),He.click(),He.remove()},Ge.append(Tt,lt),We.appendChild(Ge)}c.appendChild(We)};b(),s.addEventListener("click",T=>{T.target===s&&s.remove()}),document.body.appendChild(s)};if(window.__openFileManager=v,!(t.get("touch")==="1"||t.get("touch")!=="0"&&(navigator.maxTouchPoints||0)>0))return;const C=[["Esc","Escape","Escape"],["Enter","Enter","Enter"],["Tab","Tab","Tab"],["A","KeyA","a"],["G","KeyG","g"],["R","KeyR","r"],["S","KeyS","s"],["X","KeyX","x"],["Y","KeyY","y"],["Z","KeyZ","z"],["Del","Delete","Delete"],["1","Digit1","1"],["2","Digit2","2"],["3","Digit3","3"],["⌂","Home","Home"]],z=[["Shift","shift","ShiftLeft"],["Ctrl","ctrl","ControlLeft"],["Alt","alt","AltLeft"]],N=(a,s,c)=>window.dispatchEvent(new KeyboardEvent(a,{code:s,key:c,bubbles:!0,cancelable:!0})),J=new Set(["KeyG","KeyR","KeyS","KeyE","KeyB","KeyK"]),H=(a,s)=>{a==="KeyR"&&n.ctrl?(u=!0,d=2,o()):a==="KeyK"&&!n.ctrl?(u=!0,d=1e9,o()):a==="KeyB"&&!n.ctrl?(u=!0,h=!0,d=1,o()):J.has(a)&&!n.ctrl&&!n.shift&&!n.alt?(u=!0,d=1,o()):(a==="Enter"||a==="Escape"||a==="Tab")&&(u=!1,h=!1,o());const c=s.length===1&&n.shift?s.toUpperCase():s;N("keydown",a,c),setTimeout(()=>N("keyup",a,c),40)},q=(a,s,c)=>{a.forEach(([b,T])=>N("keydown",b,T)),N("keydown",s,c),setTimeout(()=>{N("keyup",s,c),a.forEach(([b,T])=>N("keyup",b,T))},60)},B=document.createElement("div");B.id="touchbar",o=()=>{B.style.borderColor=u?"#2a6fd6":"#555",B.style.boxShadow=u?"0 0 0 2px #2a6fd6":"none"},B.style.cssText="position:fixed;left:0;right:0;margin:0 auto;width:fit-content;bottom:30px;z-index:90;display:flex;gap:4px;padding:4px;background:rgba(28,28,28,.88);border:1px solid #555;border-radius:10px;font:600 14px system-ui,sans-serif;-webkit-user-select:none;user-select:none;touch-action:manipulation;flex-wrap:wrap;max-width:98vw;justify-content:center";const X=(a,s)=>{const c=document.createElement("button");return c.textContent=a,c.style.cssText="min-width:38px;height:36px;padding:0 6px;border-radius:7px;border:1px solid #666;background:#3a3a3a;color:#eee;font:inherit;touch-action:manipulation",c.addEventListener("pointerdown",b=>b.preventDefault()),c.addEventListener("click",s),B.appendChild(c),c};C.forEach(([a,s,c])=>X(a,()=>H(s,c))),X("↶",()=>q([["ControlLeft","Control"]],"KeyZ","z")).title="Undo (Ctrl+Z)",X("↷",()=>q([["ControlLeft","Control"],["ShiftLeft","Shift"]],"KeyZ","z")).title="Redo (Ctrl+Shift+Z)",z.forEach(([a,s,c])=>{const b=X(a,()=>{n[s]=!n[s],b.style.background=n[s]?"#2a6fd6":"#3a3a3a",N(n[s]?"keydown":"keyup",c,a)})});const xe=[["E","KeyE","e"],["F","KeyF","f"],["B","KeyB","b"],["C","KeyC","c"],["D","KeyD","d"],["H","KeyH","h"],["I","KeyI","i"],["K","KeyK","k"],["M","KeyM","m"],["N","KeyN","n"],["P","KeyP","p"],["T","KeyT","t"],["Q","KeyQ","q"],["W","KeyW","w"],["Space","Space"," "],["⌫","Backspace","Backspace"],["F2","F2","F2"],["F3","F3","F3"],[".","Period","."],["-","Minus","-"],["/","Slash","/"]],Q=document.createElement("div");Q.id="touchbar-more",Q.style.cssText="display:none;flex-basis:100%;flex-wrap:wrap;gap:4px;justify-content:center";const Ke=(a,s)=>{const c=document.createElement("button");return c.textContent=a,c.style.cssText="min-width:38px;height:36px;padding:0 6px;border-radius:7px;border:1px solid #666;background:#3a3a3a;color:#eee;font:inherit;touch-action:manipulation",c.addEventListener("pointerdown",b=>b.preventDefault()),c.addEventListener("click",s),Q.appendChild(c),c};xe.forEach(([a,s,c])=>Ke(a,()=>H(s,c))),Ke("💾",()=>q([["ControlLeft","Control"]],"KeyS","s")).title="Uložit (Ctrl+S)";const it=X("⋯",()=>{Q.style.display=Q.style.display==="none"?"flex":"none"});it.title="Další klávesy (E, Space, F2, Ctrl+S…)",X("📁",v).title="Soubory: nahrát / stáhnout",X("⌨",Fe).title="Klávesnice (psaní do polí, přejmenování)";const ct=X("✕",()=>B.remove());ct.title="Skrýt lištu",B.appendChild(Q),B.style.display="none",document.body.appendChild(B);const kt=setInterval(()=>{window.__BGUI__&&window.__BGUI__.window&&(B.style.display="flex",clearInterval(kt))},300)}new URLSearchParams(location.search).get("tel");Math.random().toString(36).slice(2,8);performance.now();const Rn=["ws","edit","sculpt","texpaint","gn","files","export","rigify","gp"],ht=new URLSearchParams(location.search),mo=(ht.get("tourpart")||Rn.join(",")).split(","),On=e=>(ht.get(e)||"").split(",").filter(Boolean),en=On("tourws"),fo=On("tourskip"),_o=+ht.get("tourrep")||1,tn=Math.max(0,+ht.get("tourwait")||0),wo=`
import json
_G = globals()
def _view():
    w = bpy.context.window_manager.windows[0]
    for a in w.screen.areas:
        if a.type == 'VIEW_3D': return w, a, [r for r in a.regions if r.type == 'WINDOW'][0]
    return w, None, None
def _rect():
    w, a, r = _view()
    return [r.x, w.height - r.y - r.height, r.width, r.height] if a else None
def _px(co):
    from bpy_extras import view3d_utils
    w, a, r = _view(); p = view3d_utils.location_3d_to_region_2d(r, a.spaces[0].region_3d, co)
    return None if p is None else [r.x + p.x, w.height - (r.y + p.y)]
def _shade(t):
    w, a, r = _view()
    if a: a.spaces[0].shading.type = t
    return bool(a)
def _state():
    o = bpy.context.view_layer.objects.active; s = {'mode': bpy.context.mode, 'objs': len(bpy.data.objects), 'ws': bpy.context.window_manager.windows[0].workspace.name}
    if o:
        s.update(ob=o.name, type=o.type)
        if o.type == 'MESH':
            if o.mode == 'EDIT': o.update_from_editmode()
            s.update(v=len(o.data.vertices), zsum=round(sum(x.co.z for x in o.data.vertices), 4))
    return s
def _tour_tick():
    if os.path.exists('/tmp/tour_cmd'):
        s = open('/tmp/tour_cmd').read(); os.remove('/tmp/tour_cmd'); out = None
        try:
            if s.startswith('eval:'): out = eval(s[5:], _G)
            else: exec(s, _G)
        except Exception as e: out = {'err': repr(e)}
        _say('AUTO_TOUR_R ' + json.dumps(out))
    return 0.05
bpy.app.timers.register(_tour_tick, first_interval=0.5, persistent=True)
_gated(lambda: _say('AUTO_TOUR_READY'))`,P=e=>new Promise(t=>setTimeout(t,e)),At=()=>document.getElementById("canvas"),nn=()=>window.__DPR__||1,oe=(e,t,n,o=0,r=0)=>{const i=At().getBoundingClientRect();At().dispatchEvent(new MouseEvent(e,{bubbles:!0,cancelable:!0,view:window,clientX:i.left+t/nn(),clientY:i.top+n/nn(),button:o,buttons:r}))},yo=e=>/^[a-z]$/.test(e)?["Key"+e.toUpperCase(),e]:/^[0-9]$/.test(e)?["Digit"+e,e]:[e,e],Me=(e,t,n,o={})=>window.dispatchEvent(new KeyboardEvent(e,{code:t,key:n,bubbles:!0,cancelable:!0,ctrlKey:!!o.ctrl,shiftKey:!!o.shift})),ee=async(e,t={},n=400)=>{const[o,r]=yo(e);t.ctrl&&Me("keydown","ControlLeft","Control",{ctrl:!0}),t.shift&&Me("keydown","ShiftLeft","Shift",t),Me("keydown",o,r,t),await P(40),Me("keyup",o,r,t),t.shift&&Me("keyup","ShiftLeft","Shift",{ctrl:t.ctrl}),t.ctrl&&Me("keyup","ControlLeft","Control"),await P(n)},pt=async(e,t,n,o,r=16)=>{oe("mousemove",e,t),await P(200),oe("mousedown",e,t,0,1),await P(60);for(let i=1;i<=r;i++)oe("mousemove",e+(n-e)*i/r,t+(o-t)*i/r,0,1),await P(30);oe("mouseup",n,o,0,0),await P(800)},Pt=async(e,t)=>{oe("mousemove",e,t),await P(250),oe("mousedown",e,t,0,1),await P(70),oe("mouseup",e,t,0,0),await P(500)};let Ae=null;function ho(e){Ae&&Ae(JSON.parse(e))}const on=24e4,G=e=>new Promise((t,n)=>{const o=setTimeout(()=>{Ae=null,clearInterval(i),n(new Error("HANG: Python neodpověděl do "+on/1e3+" s"))},on),r=performance.now(),i=setInterval(()=>{window.__GPU_LOST__&&performance.now()-r>15e3&&(clearTimeout(o),clearInterval(i),Ae=null,n(new Error("HANG: Python po ztrátě GPU neodpověděl do 15 s")))},1e3);Ae=u=>{clearTimeout(o),clearInterval(i),Ae=null,u&&u.err?n(new Error(u.err)):t(u)};const l=window.Module.FS;try{l.unlink("/tmp/tour_cmd")}catch{}l.writeFile("/tmp/tour_cmd",e)}),j=e=>G("eval:"+e),bo=async(e=1500)=>{await j("0"),await P(e),await j("0")},se=(e,t)=>{if(!e)throw new Error(t)};async function go(){const e=await j("_rect()").catch(()=>null);return new Promise(t=>requestAnimationFrame(async()=>{try{const n=await createImageBitmap(At()),o=256/Math.max(n.width,n.height),r=document.createElement("canvas");r.width=Math.round(n.width*o),r.height=Math.round(n.height*o);const i=r.getContext("2d",{willReadFrequently:!0});i.drawImage(n,0,0,r.width,r.height);const l=e?e.map(y=>Math.round(y*o)):[0,0,r.width,r.height],u=i.getImageData(l[0],l[1],Math.max(1,l[2]),Math.max(1,l[3])).data;let h=0,d=0,p=0;for(let y=0;y<u.length;y+=4){const E=(u[y]+u[y+1]+u[y+2])/3;h+=E,d+=E*E,p++}const _=Math.sqrt(Math.max(0,d/p-h/p*(h/p)));t({url:r.toDataURL("image/jpeg",.6),std:Math.round(_*10)/10,blank:_<1})}catch(n){t({url:"",std:-1,blank:!0,err:String(n)})}}))}let Je=null,Be=!1,vo=0;const mt=window.__TOUR=[],A=async(e,t,n=1500)=>{if(Be)return;Je={errs:[]};const o=performance.now();let r=!0,i="";try{await t(),await bo(n)}catch(d){r=!1,i=String(d.message||d).slice(0,300),i.startsWith("HANG")&&(Be=!0)}window.__GPU_LOST__&&(r=!1,i="GPU LOST "+window.__GPU_LOST__+(i?" | "+i:""),Be=!0);const l=Math.round(performance.now()-o),u=Be?{url:"",std:-1,blank:!0}:await go(),h={i:vo++,name:e,ok:r,err:i,ms:l,gpuerrs:Je.errs.slice(0,4),nerr:Je.errs.length,blank:u.blank,std:u.std};mt.push(h),console.log("TOUR_STEP "+JSON.stringify(h)),{...h,shot:u.url}},Ee=()=>G("bpy.ops.wm.read_homefile(app_template='', use_factory_startup=True)"),Z=async(e,t)=>{const n=await j("_state()");return se(e(n),t+" "+JSON.stringify(n)),n},$e=async()=>{const e=await j("_rect()");return[e[0]+e[2]/2,e[1]+e[3]/2]},Ve=e=>G(`bpy.context.window.workspace = bpy.data.workspaces[${JSON.stringify(e)}]`),xo={ws:async()=>{for(let e=0;e<_o;e++)for(const t of await j("[w.name for w in bpy.data.workspaces]")){const n=(e?"r"+e+"_":"")+t.replace(/ /g,"_"),o=t.replace(/ /g,"_");if(!(en.length&&!en.includes(o)||fo.includes(o))&&(await A("ws_"+n,()=>Ve(t),2500),!!await j("bool(_view()[1])"))){for(const r of["SOLID","MATERIAL","RENDERED","WIREFRAME"])await A(`ws_${n}_${r}`,()=>G(`_shade('${r}')`),r==="MATERIAL"||r==="RENDERED"?4e3:1500);await G("_shade('SOLID')").catch(()=>{})}}await Ve("Layout").catch(()=>{})},edit:async()=>{await A("edit_enter",async()=>{await Ee(),await P(1500);const[e,t]=await $e();oe("mousemove",e,t),await P(300),await ee("Tab",{},900),await Z(n=>n.mode==="EDIT_MESH","Tab nepřepnul")}),await A("edit_extrude",async()=>{await G("import bmesh; o=bpy.context.object; b=bmesh.from_edit_mesh(o.data); [f.select_set(False) for f in b.faces]; [e.select_set(False) for e in b.edges]; [v.select_set(False) for v in b.verts]; f=max(b.faces,key=lambda f:f.calc_center_median().z); f.select_set(True); b.select_flush(True); bmesh.update_edit_mesh(o.data)");const[e,t]=await $e();oe("mousemove",e,t),await P(300),await ee("e"),await ee("1"),await ee("Enter",{},900),await Z(n=>n.v===12,"E 1: čekám 12 vrcholů")}),await A("edit_loopcut",async()=>{const e=await j("(lambda o: _px(o.matrix_world @ ((o.data.vertices[max(range(8), key=lambda i: o.data.vertices[i].co.x - o.data.vertices[i].co.y + o.data.vertices[i].co.z)].co + o.data.vertices[max(range(8), key=lambda i: o.data.vertices[i].co.x - o.data.vertices[i].co.y - o.data.vertices[i].co.z)].co) / 2)))(bpy.context.object)");oe("mousemove",e[0],e[1]),await P(300),await ee("r",{ctrl:!0},900),oe("mousemove",e[0]+1,e[1]+1),await P(500),await Pt(e[0]+1,e[1]+1),await Pt(e[0]+1,e[1]+1),await P(600),await Z(t=>t.v>12,"Ctrl+R: vrcholů má přibýt")}),await A("edit_undo",async()=>{const e=await j("_state()");await ee("z",{ctrl:!0},900),await Z(t=>t.v<e.v,"Ctrl+Z nevrátil")}),await A("edit_redo",async()=>{const e=await j("_state()");await ee("z",{ctrl:!0,shift:!0},900),await Z(t=>t.v>e.v,"Ctrl+Shift+Z nevrátil")}),await A("edit_exit",async()=>{await ee("Tab",{},900),await Z(e=>e.mode==="OBJECT","Tab zpět")})},sculpt:async()=>{let e=0;await A("sculpt_enter",async()=>{await Ee(),await P(1200),await G("bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1.3)"),await P(600),await Ve("Sculpting"),await P(1500),e=(await Z(t=>t.mode==="SCULPT","workspace Sculpting")).zsum},2500),await A("sculpt_stroke",async()=>{const[t,n]=await $e();await pt(t-40,n-30,t+60,n+10),await Z(o=>o.zsum!==e,"tah nezměnil mesh")},2e3),await A("sculpt_undo",async()=>{await ee("z",{ctrl:!0},1e3),await Z(t=>t.zsum===e,"Ctrl+Z nevrátil")})},texpaint:async()=>{const e="(lambda p: sum(1 for i in range(0,len(p),4) if p[i]<0.99))(list(bpy.data.images['TOUR'].pixels))";await A("texpaint_enter",async()=>{await Ee(),await P(1200),await G("o=bpy.context.view_layer.objects.active; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(); bpy.ops.object.mode_set(mode='OBJECT'); img=bpy.data.images.new('TOUR',256,256); img.generated_color=(1,1,1,1); m=bpy.data.materials.new('TM'); m.use_nodes=True; n=m.node_tree.nodes.new('ShaderNodeTexImage'); n.image=img; m.node_tree.links.new(n.outputs[0],m.node_tree.nodes['Principled BSDF'].inputs['Base Color']); o.data.materials.clear(); o.data.materials.append(m); m.node_tree.nodes.active=n"),await P(800),await Ve("Texture Paint"),await P(1500),await Z(t=>t.mode==="PAINT_TEXTURE","workspace Texture Paint")},2500),await A("texpaint_stroke",async()=>{await G("bpy.context.tool_settings.image_paint.brush.color=(1,0,0)");const t=await j(e),[n,o]=await $e();await pt(n-30,o-20,n+40,o+5);const r=await j(e);se(r>t,`tah neobarvil pixely (${t} -> ${r})`)},2e3)},gn:async()=>{await A("gn_workspace",async()=>{await Ee(),await P(1200),await Ve("Geometry Nodes")},2500),await A("gn_modifier",async()=>{await G("o=bpy.context.view_layer.objects.active; m=o.modifiers.new('G','NODES'); t=bpy.data.node_groups.new('T','GeometryNodeTree'); t.interface.new_socket('Geometry',in_out='INPUT',socket_type='NodeSocketGeometry'); t.interface.new_socket('Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry'); i=t.nodes.new('NodeGroupInput'); u=t.nodes.new('NodeGroupOutput'); d=t.nodes.new('GeometryNodeDistributePointsOnFaces'); p=t.nodes.new('GeometryNodeInstanceOnPoints'); c=t.nodes.new('GeometryNodeMeshIcoSphere'); r=t.nodes.new('GeometryNodeRealizeInstances'); c.inputs['Radius'].default_value=0.05; d.inputs['Density'].default_value=50; L=t.links.new; L(i.outputs[0],d.inputs['Mesh']); L(d.outputs['Points'],p.inputs['Points']); L(c.outputs['Mesh'],p.inputs['Instance']); L(p.outputs[0],r.inputs[0]); L(r.outputs[0],u.inputs[0]); m.node_group=t"),await P(1500);const e=await j("len(bpy.context.view_layer.objects.active.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices)");se(e>100,`scatter: ${e} vrcholů`)},2500),await A("gn_MATERIAL",()=>G("_shade('MATERIAL')"),4e3)},files:async()=>{await A("file_save",async()=>{await Ee(),await P(1200),await G("bpy.ops.mesh.primitive_uv_sphere_add(location=(3,0,0))"),await G("bpy.ops.wm.save_as_mainfile(filepath='/opfs/home/tour.blend')"),se(await j("bpy.data.filepath.endswith('tour.blend')"),"soubor neuložen")}),await A("file_new",async()=>{await Ee(),await P(1500),await Z(e=>e.objs===3,"nový soubor")}),await A("file_reopen",async()=>{await G("bpy.ops.wm.open_mainfile(filepath='/opfs/home/tour.blend')"),await P(2e3),await Z(e=>e.objs===4,"otevřený soubor")})},export:async()=>{await A("export_gltf",async()=>{await G("bpy.ops.export_scene.gltf(filepath='/opfs/home/tour.glb')");const e=await j("os.path.getsize('/opfs/home/tour.glb')");se(e>100,`glb ${e} B`)})},rigify:async()=>{const e="(lambda ob: (lambda b: (b.name, _px(ob.matrix_world @ ((b.head + b.tail) / 2))))(ob.pose.bones['NAME']))(bpy.context.object)";await A("rigify_generate",async()=>{await Ee(),await P(1200),await G("bpy.ops.preferences.addon_enable(module='rigify'); bpy.ops.object.select_all(action='DESELECT'); bpy.ops.object.armature_human_metarig_add(); bpy.ops.pose.rigify_generate()"),await P(2e3),se(await j("'rig' in bpy.data.objects or any(o.name.startswith('rig') for o in bpy.data.objects)"),"rig nevznikl")},2500),await A("rigify_pose",async()=>{await G("o=[o for o in bpy.data.objects if o.name.startswith('rig') and o.type=='ARMATURE'][0]; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.select_all(action='DESELECT')"),await Z(t=>t.mode==="POSE","pose mode")}),await A("rigify_click",async()=>{const t="torso",n=await j(e.replace("NAME",t));se(n[1],"kost mimo pohled"),await Pt(n[1][0],n[1][1]),await P(700);const o=await j("bpy.context.active_pose_bone.name if bpy.context.active_pose_bone else ''");se(o!=="",`klik na ${t} nevybral nic`)}),await A("rigify_box",async()=>{await G("bpy.ops.pose.select_all(action='DESELECT')");const t=await j("_rect()");oe("mousemove",t[0]+t[2]/2,t[1]+t[3]/2),await P(300),await ee("b",{},500),await pt(t[0]+t[2]*.2,t[1]+t[3]*.1,t[0]+t[2]*.8,t[1]+t[3]*.9);const n=await j("len(bpy.context.selected_pose_bones or [])");se(n>0,"box vybral 0 kostí")})},gp:async()=>{const e="(lambda o: sum(len(d.strokes) for l in o.data.layers for d in [l.current_frame().drawing] if l.current_frame()))(bpy.context.view_layer.objects.active)";let t=0;await A("gp_template",async()=>{await G("bpy.ops.wm.read_homefile(app_template='2D_Animation', use_factory_startup=True)"),await P(5e3),ee("Escape"),await P(600),t=await j(e)},2500),await A("gp_stroke",async()=>{const[n,o]=await $e();await pt(n-100,o-30,n+100,o+20,20);const r=await j(e);se(r===t+1,`tah nepřibyl (${t} -> ${r})`)},2e3),await A("gp_SOLID",()=>G("_shade('SOLID')"),2e3),await A("gp_WIREFRAME",()=>G("_shade('WIREFRAME')"),2e3),await A("gp_undo",async()=>{await ee("z",{ctrl:!0},900);const n=await j(e);se(n===t,`Ctrl+Z (${n})`)})}};async function Eo(){try{new BroadcastChannel("blender-gpuerr").onmessage=n=>{const o=String(n.data);Je&&!o.startsWith("PIPE_SPARSE")&&Je.errs.push(o.slice(0,200))}}catch{}const e=performance.now();if(await P(1e3),await ee("Escape",{},600),tn)for(let n=0;n<tn;n+=10)await P(1e4);await A("boot",async()=>{await Z(n=>n.objs===3,"startovní scéna")});for(const n of Rn)if(mo.includes(n)&&!Be)try{await xo[n]()}catch(o){await A(n+"_part",()=>{throw o})}const t=mt.filter(n=>!n.ok||n.blank||n.nerr).length;console.log(`TOUR_DONE steps=${mt.length} problem=${t} s=${Math.round((performance.now()-e)/1e3)} hung=${Be}`),mt.length,Math.round((performance.now()-e)/1e3),window.__AUTO_DONE="tour"}const ue=(e,t)=>{e==="auto_done"&&(window.__AUTO_DONE=t.name)},Ce=new URLSearchParams(location.search),we=Ce.get("auto")||"",de=`import bpy, sys, os
def _say(s):
    print(s); sys.stdout.flush()
def _v3d():
    for a in bpy.context.window_manager.windows[0].screen.areas:
        if a.type == 'VIEW_3D': return a
def _mp():
    a = _v3d()
    if a: a.spaces[0].shading.type = 'MATERIAL'
    _say('AUTO_STEP mp_on')
    return None
def _gated(fn):                               # čeká na /tmp/auto_go (JS ho zapíše, až je Blender zahřátý)
    def _poll():
        if os.path.exists('/tmp/auto_go'):
            fn(); return None
        return 1.0
    bpy.app.timers.register(_poll, first_interval=1.0)
`,Bt={light:de+`
_n = [0]
def _move():
    L = bpy.data.objects.get('Light')
    if L is None or _n[0] >= 10:
        _say('AUTO_DONE light'); return None
    _n[0] += 1
    L.location.x = 4.0 * (-1 if _n[0] % 2 else 1); L.location.z = 3.0 + 0.4 * _n[0]
    _say('AUTO_STEP light_%d' % _n[0])
    return 1.0
_gated(lambda: (_mp(), bpy.app.timers.register(_move, first_interval=4.0)))`,lightdrag:de+`
def _sel():
    L = bpy.data.objects.get('Light')
    bpy.ops.object.select_all(action='DESELECT')
    L.select_set(True); bpy.context.view_layer.objects.active = L
    _say('AUTO_STEP light_selected'); _say('AUTO_DRAG_READY')
    return None
_gated(lambda: (_mp(), bpy.app.timers.register(_sel, first_interval=4.0)))`,orbit:de+`
_gated(lambda: (_mp(), bpy.app.timers.register(lambda: (_say('AUTO_ORBIT_READY'), None)[1], first_interval=4.0)))`,soak:de+`
import math, time
_t0 = [0.0]; _k = [0]; _p = [0]
def _post():
    a = _v3d()
    if not a: return 2.0
    if _p[0] >= 6:
        _say('AUTO_DONE soak'); return None
    t = 'RENDERED' if _p[0] % 2 == 0 else 'MATERIAL'
    _p[0] += 1
    _say('AUTO_STEP post_shade_%s_%d' % (t, _p[0]))
    a.spaces[0].shading.type = t
    return 15.0
def _soak():
    if not _t0[0]: _t0[0] = time.time()
    el = time.time() - _t0[0]
    if el > float(SOAK_SEC):
        if 'R' in 'SOAK_MODE':
            _say('AUTO_STEP soak_done_switching'); bpy.app.timers.register(_post, first_interval=1.0); return None
        _say('AUTO_DONE soak'); return None
    _k[0] += 1; k = _k[0]
    L = bpy.data.objects.get('Light')
    if L and 'l' in 'SOAK_MODE': L.location.x = 4.0 * math.sin(k / 5.0); L.location.z = 4.0 + math.cos(k / 3.0)
    ob = bpy.data.objects.get('Cube')
    if ob and 'm' in 'SOAK_MODE':
        if not ob.data.materials:
            m = bpy.data.materials.new('SoakMat'); m.use_nodes = True; ob.data.materials.append(m)
        ob.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (abs(math.sin(k / 7.0)), abs(math.cos(k / 11.0)), 0.3, 1.0)
    a = _v3d()
    if a and 'o' in 'SOAK_MODE': a.spaces[0].region_3d.view_rotation.rotate(__import__('mathutils').Euler((0, 0, 0.05)))
    if a:
        for r in a.regions: r.tag_redraw()          # H50: bez toho z timeru nevznikne překreslení (rt_frame stál na 18)
    if k % 30 == 0: _say('AUTO_STEP soak_%ds' % int(el))
    return 0.25 if 'f' in 'SOAK_MODE' else 1.0
if 'SOAK_SCENE' == 'vol':      # H50: kostka s Principled Volume + 4 barevná světla (scéna z hlášení Lukáše)
    ob = bpy.data.objects['Cube']; m = bpy.data.materials.new('Vol'); m.use_nodes = True; nt = m.node_tree
    for n in list(nt.nodes):
        if n.type == 'BSDF_PRINCIPLED': nt.nodes.remove(n)
    vol = nt.nodes.new('ShaderNodeVolumePrincipled'); vol.inputs['Density'].default_value = 1.0
    nt.links.new(vol.outputs['Volume'], [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0].inputs['Volume'])
    ob.data.materials.clear(); ob.data.materials.append(m)
    for i, c in enumerate([(1, 0, 0), (0, 1, 0), (0, 0, 1)]):
        ld = bpy.data.lights.new('VL%d' % i, 'POINT'); ld.color = c; ld.energy = 800
        lo = bpy.data.objects.new('VL%d' % i, ld); lo.location = (3 * (i - 1), -3, 3); bpy.context.scene.collection.objects.link(lo)
_gated(lambda: (_mp(), bpy.app.timers.register(_soak, first_interval=4.0)))`.replace("SOAK_SEC",String(+Ce.get("soaksec")||600)).replace("SOAK_MODE",Ce.get("soakmode")||"lmo").replace("SOAK_SCENE",Ce.get("soakscene")||""),ws:de+`
_ws = [None, 0]
def _next():
    names = [w.name for w in bpy.data.workspaces]
    if _ws[1] >= len(names):
        _say('AUTO_DONE ws'); return None
    n = names[_ws[1]]; _ws[1] += 1
    _say('AUTO_STEP ws_' + n.replace(' ', '_'))        # před přepnutím: když to zamrzne, poslední krok = viník
    bpy.context.window.workspace = bpy.data.workspaces[n]
    return 6.0
_gated(lambda: bpy.app.timers.register(_next, first_interval=2.0))`,tmpl:de+`
def _load():
    _say('AUTO_STEP tmpl_load_' + 'TMPL_NAME')
    bpy.ops.wm.read_homefile(app_template='TMPL_NAME')
    _say('AUTO_STEP tmpl_loaded')
    bpy.app.timers.register(lambda: (_say('AUTO_DONE tmpl'), None)[1], first_interval=30.0, persistent=True)
    return None
_gated(lambda: bpy.app.timers.register(_load, first_interval=2.0))`.replace("TMPL_NAME",Ce.get("tmpl")||"2D_Animation").replace("TMPL_NAME",Ce.get("tmpl")||"2D_Animation"),rendered:de+`
_r = [0]
def _sw():
    a = _v3d()
    if not a: return 2.0
    if _r[0] >= 10:
        _say('AUTO_DONE rendered'); return None
    t = 'RENDERED' if _r[0] % 2 == 0 else 'MATERIAL'
    _r[0] += 1
    _say('AUTO_STEP shade_%s_%d' % (t, _r[0]))
    a.spaces[0].shading.type = t
    return 15.0
_gated(lambda: bpy.app.timers.register(_sw, first_interval=3.0))`,tour:de+wo,mp:de+`
_gated(lambda: (_mp(), bpy.app.timers.register(lambda: (_say('AUTO_DONE mp'), None)[1], first_interval=60.0)))`};function ko(){return Bt[we]?["--python-expr",Bt[we]]:[]}const ie=e=>new Promise(t=>setTimeout(t,e)),Ln=()=>document.getElementById("canvas"),pe=(e,t,n,o=0,r=0)=>Ln().dispatchEvent(new MouseEvent(e,{bubbles:!0,cancelable:!0,view:window,clientX:t,clientY:n,button:o,buttons:r})),_t=(e,t,n)=>window.dispatchEvent(new KeyboardEvent(e,{code:t,key:n,bubbles:!0,cancelable:!0})),Dt=()=>{const e=Ln().getBoundingClientRect();return[e.left+e.width*.5,e.top+e.height*.45,e]};async function Mn(){const[e,t]=Dt();pe("mousemove",e,t),await ie(200),_t("keydown","Escape","Escape"),await ie(50),_t("keyup","Escape","Escape"),await ie(400)}async function To(){const[e,t]=Dt();await Mn(),pe("mousemove",e,t),await ie(300),_t("keydown","KeyG","g"),await ie(50),_t("keyup","KeyG","g"),await ie(300);for(let n=1;n<=120;n++)pe("mousemove",e+150*Math.sin(n/12),t+100*Math.cos(n/12)),await ie(33);pe("mousedown",e,t,0,1),await ie(70),pe("mouseup",e,t,0,0),ue("auto_step",{name:"drag_done"}),ue("auto_done",{name:we})}async function So(){const[e,t]=Dt();await Mn(),pe("mousemove",e,t),await ie(200),pe("mousedown",e,t,1,4);for(let n=1;n<=150;n++)pe("mousemove",e+200*Math.sin(n/15),t+80*Math.sin(n/7),1,4),await ie(33);pe("mouseup",e,t,1,0),ue("auto_done",{name:we})}let Rt=0,an=!1;function Po(){if(!Bt[we])return;const e=performance.now();let t=9999,n=0;try{new BroadcastChannel("blender-perf").onmessage=r=>{t=r.data.dt_avg_ms,n=performance.now()}}catch{}const o=setInterval(()=>{if(an){clearInterval(o);return}const r=performance.now()-n<3e3?t:9999;if(Rt=window.__BGUI__&&window.__BGUI__.window&&r<150?Rt+1:0,Rt>=3||performance.now()-e>12e4&&window.__BGUI__&&window.__BGUI__.window)try{window.Module.FS.writeFile("/tmp/auto_go","1"),an=!0,ue("auto_step",{name:"go"})}catch(i){console.log("auto_go failed",i)}},1e3)}function Ro(e){if(!we||!e.startsWith("AUTO_"))return;const t=e.trim();if(t.startsWith("AUTO_TOUR_R ")){ho(t.slice(12));return}if(t==="AUTO_TOUR_READY"){Eo();return}window.__AUTO_LOG=(window.__AUTO_LOG||[]).concat(t),t==="AUTO_DRAG_READY"?To():t==="AUTO_ORBIT_READY"?So():t.startsWith("AUTO_DONE")?ue("auto_done",{name:we}):ue("auto_step",{name:t.slice(10)})}if(we){let e=0;const t=setInterval(()=>{e++;const n=document.getElementById("gpu-ack");n&&!n.checked&&(n.checked=!0,n.dispatchEvent(new Event("change",{bubbles:!0})));const o=document.getElementById("start-btn");o&&!o.disabled?(o.click(),clearInterval(t),ue("auto_launch",{})):e>=600?(clearInterval(t),ue("auto_launch_fail",{disabled:!!(o&&o.disabled)})):e%30===0&&ue("auto_launch_wait",{disabled:!!(o&&o.disabled)})},1e3)}const Oo=new URLSearchParams(location.search).get("sw")?new URLSearchParams(location.search).get("sw")==="1":!0;window.__swCheck=Promise.resolve();const Ye=e=>"v"+(e&&e.v||"1"),rn=new URLSearchParams(location.search);let sn=!1,It=performance.now();for(const e of["pointerdown","pointermove","keydown","wheel","touchstart"])addEventListener(e,()=>{It=performance.now()},{capture:!0,passive:!0});function Lo(e){if(sn)return;sn=!0;const t=window.Module&&window.Module.FS,n=()=>{let o="";try{o=new TextDecoder().decode(t.readFile("/tmp/upd_state.txt")).trim()}catch{}if(o==="saved"||o==="clean"){sessionStorage.setItem("auto_upd",Ye(e)),sessionStorage.setItem("upd_note",o),sessionStorage.setItem("upd_autostart","1"),console.log("O1D updating",o),navigator.serviceWorker.controller&&navigator.serviceWorker.controller.postMessage({type:"update"});return}if(performance.now()-It>2e3&&o!=="asked")try{t.writeFile("/tmp/upd_req.txt","1"),t.writeFile("/tmp/upd_state.txt","asked")}catch{}else if(performance.now()-It<=2e3&&o==="asked")try{t.unlink("/tmp/upd_req.txt"),t.writeFile("/tmp/upd_state.txt","")}catch{}setTimeout(n,1e3)};console.log("O1D update found while running, waiting for idle"),n()}if(Oo&&"serviceWorker"in navigator&&window.self===window.top){window.__swCheck=new Promise(t=>{const n=()=>t();setTimeout(n,1e4),navigator.serviceWorker.addEventListener("message",o=>{const r=o.data&&o.data.type;if(r==="version-ok")n();else if(r==="update-available"&&!window.__blenderStarted&&sessionStorage.getItem("auto_upd")!==Ye(o.data)){sessionStorage.setItem("auto_upd",Ye(o.data)),sessionStorage.setItem("upd_note","1");const i=document.getElementById("splash-status");i&&(i.textContent="Aktualizuji na novou verzi…"),navigator.serviceWorker.controller&&navigator.serviceWorker.controller.postMessage({type:"update"})}}),navigator.serviceWorker.ready.then(o=>o.active&&o.active.postMessage({type:"check"})).catch(n)}),navigator.serviceWorker.register("./sw.js").then(async()=>{const t=await navigator.serviceWorker.ready;if(!crossOriginIsolated&&!sessionStorage.getItem("coi_reload")){sessionStorage.setItem("coi_reload","1"),location.reload();return}const n=[location.pathname,...performance.getEntriesByType("resource").map(o=>o.name)];t.active&&t.active.postMessage({type:"precache",urls:n}),navigator.storage&&navigator.storage.persist&&navigator.storage.persist().catch(()=>{})}).catch(t=>console.warn("sw register failed",t)),navigator.serviceWorker.addEventListener("message",t=>{if(!(t.data&&t.data.type==="update-available"&&!window.__blenderStarted&&sessionStorage.getItem("auto_upd")!==Ye(t.data)))if(t.data&&t.data.type==="update-available"&&window.__blenderStarted&&sessionStorage.getItem("auto_upd")!==Ye(t.data))Lo(t.data);else if(t.data&&t.data.type==="update-available"&&!document.getElementById("sw-update")){const n=document.createElement("div");n.id="sw-update",n.style.cssText="position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:2000;padding:8px 14px;border-radius:8px;background:#e87d0d;color:#111;font:600 14px system-ui;cursor:pointer",n.textContent="Je nová verze Blenderu — klepni pro aktualizaci (neuložená práce se ztratí)",n.onclick=()=>navigator.serviceWorker.controller&&navigator.serviceWorker.controller.postMessage({type:"update"}),document.body.appendChild(n)}else t.data&&t.data.type==="updated"&&location.reload()});const e=()=>{rn.has("updevery")&&console.log("O1D ping",!!navigator.serviceWorker.controller,!!window.__blenderStarted),navigator.serviceWorker.controller&&window.__blenderStarted&&navigator.serviceWorker.controller.postMessage({type:"check"})};setInterval(e,+(rn.get("updevery")||300)*1e3),document.addEventListener("visibilitychange",()=>{document.hidden||e()})}fetch("version.json").then(e=>e.json()).then(e=>{const t=document.getElementById("build-version");t&&e&&e.v&&(t.textContent="build "+new Date(e.v).toLocaleString("cs-CZ",{day:"numeric",month:"numeric",hour:"2-digit",minute:"2-digit"}))}).catch(()=>{});const Mo=document.getElementById("splash"),Co=document.getElementById("splash-shell"),Ao=document.getElementById("stage-card"),Bo=document.querySelector(".stage"),Cn=document.getElementById("splash-status"),Io=document.getElementById("progress-phase"),cn=document.getElementById("progress-percent"),Uo=document.getElementById("progress-fill"),ln=document.querySelector(".progress-track"),qe=document.getElementById("console-output"),ke=document.getElementById("start-btn"),dn=document.getElementById("gpu-warning"),zo=document.getElementById("gpu-warning-text"),pn=document.getElementById("gpu-ack-row"),An=document.getElementById("gpu-ack");function jt(e){Co.dataset.phase=e,Ao.dataset.phase=e,Bo.dataset.phase=e}const Ft={log:console.log.bind(console),warn:console.warn.bind(console),error:console.error.bind(console)},No=400,Do=e=>{if(e instanceof Error)return e.stack||e.message;if(typeof e=="string")return e;try{return JSON.stringify(e)}catch{return String(e)}};function Kt(e,t){const n=document.createElement("div");n.className=`console-line ${e}`;const o=document.createElement("span");for(o.className="console-prefix",o.textContent=`[${e}] `,n.append(o,t.map(Do).join(" ")),qe.appendChild(n);qe.childElementCount>No;)qe.firstElementChild?.remove();qe.scrollTop=qe.scrollHeight}console.log=(...e)=>{Kt("log",e),Ft.log(...e)};console.warn=(...e)=>{Kt("warn",e),Ft.warn(...e)};console.error=(...e)=>{Kt("error",e),Ft.error(...e)};const F=e=>console.log(e);function un(e){const t=["B","KB","MB","GB"];let n=e,o=0;for(;n>=1024&&o<t.length-1;)n/=1024,o++;return`${n>=10||o===0?n.toFixed(0):n.toFixed(1)} ${t[o]}`}function Wt(e){const t=e.percent==null?void 0:Math.max(0,Math.min(1,e.percent));if(Cn.textContent=e.loaded&&e.total?`${e.message} · ${un(e.loaded)} / ${un(e.total)}`:e.message,Io.textContent=e.phase[0].toUpperCase()+e.phase.slice(1),t==null){ln.removeAttribute("aria-valuenow"),cn.textContent="";return}const n=Math.round(t*100);Uo.style.width=`${n}%`,ln.setAttribute("aria-valuenow",String(n)),cn.textContent=`${n}%`}const mn=e=>{Cn.textContent=e},V={assets:{loaded:0,total:0},wasm:{loaded:0,total:0}};function Ut(){const e=V.assets.loaded+V.wasm.loaded,t=V.assets.total&&V.wasm.total?V.assets.total+V.wasm.total:void 0;Wt({phase:"downloading",loaded:e,total:t,percent:t?e/t:void 0,message:"Downloading Blender"})}const bt="blender-bin-v1",jo=e=>[e.headers.get("etag"),e.headers.get("last-modified"),e.headers.get("content-length")].join("|");async function fn(e){try{const t=new AbortController,n=setTimeout(()=>t.abort(),4e3),o=await fetch(e,{method:"HEAD",cache:"no-store",signal:t.signal});return clearTimeout(n),o.ok?jo(o):null}catch{return null}}async function Fo(e,t,n=!1){let o=null;try{o=await caches.open(bt)}catch{}if(o&&!n)try{const l=await o.match(e);if(l){const u=await fn(e);if(u===null||u===l.headers.get("x-bin-token")){const h=new Uint8Array(await l.arrayBuffer());return V[t].loaded=V[t].total=h.length,Ut(),console.log("bin cache hit",e,h.length,u===null?"(server unreachable)":""),h}await o.delete(e)}}catch(l){console.warn("bin cache read failed",e,String(l))}const r=o?await fn(e):null,i=await Ko(e,t);if(o)try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist().catch(()=>{}),await o.put(e,new Response(i,{headers:{"x-bin-token":r??"","content-length":String(i.length)}}))}catch(l){console.warn("bin cache write failed (quota?)",e,String(l));try{await o.delete(e)}catch{}}return i}async function Ko(e,t){for(let n=1;;n++)try{return await Wo(e,t)}catch(o){if(n>=4)throw o;for(console.warn("fetch retry",n,e,String(o)),V[t].loaded=0,V[t].total=0;document.hidden;)await new Promise(r=>setTimeout(r,500));await new Promise(r=>setTimeout(r,800*n))}}async function Wo(e,t){const n=await fetch(e);if(!n.ok||!n.body)throw new Error(`${e}: HTTP ${n.status}`);V[t].total=Number(n.headers.get("Content-Length"))||0;const o=n.body.getReader(),r=[];for(;;){const{done:u,value:h}=await o.read();if(u)break;r.push(h),V[t].loaded+=h.byteLength,Ut()}V[t].total||(V[t].total=V[t].loaded),Ut();const i=new Uint8Array(V[t].loaded);let l=0;for(const u of r)i.set(u,l),l+=u.length;return i}const gt=new Worker(new URL(""+new URL("zstd_worker-BnM-co9b.js",import.meta.url).href,import.meta.url),{type:"module"}),Ze=new Map;let Go=0;gt.onmessage=e=>{const{id:t,out:n,err:o}=e.data,r=Ze.get(t);Ze.delete(t),o?r.rej(new Error(o)):r.res(n)};gt.onerror=e=>{for(const t of Ze.values())t.rej(new Error("zstd worker: "+(e.message||"error")));Ze.clear()};const Ho=(e,t)=>new Promise((n,o)=>{const r=++Go;Ze.set(r,{res:n,rej:o}),gt.postMessage({id:r,buf:e.buffer,size:t},[e.buffer])}),wt=await(async()=>{try{const e=await(await fetch("manifest.json")).text(),t=JSON.parse(e);try{localStorage.setItem("manifest.json",e)}catch{}return t}catch(e){const t=localStorage.getItem("manifest.json");if(t)return JSON.parse(t);throw e}})(),Bn=e=>{try{return localStorage.getItem(e)}catch{return null}},_n=(e,t)=>{try{t?localStorage.setItem(e,"1"):localStorage.removeItem(e)}catch{}},Gt=(()=>{const e=new URLSearchParams(location.search);return e.get("ipad")==="1"||e.get("ipad")!=="0"&&navigator.maxTouchPoints>1&&/Macintosh|iPad/.test(navigator.userAgent)})(),$o=(()=>{const e=new URLSearchParams(location.search).get("full");return e==="1"||e!=="0"&&Bn("full_exp")==="1"})(),ot=()=>{const e=new URLSearchParams(location.search);return e.get("wasm")&&wt[e.get("wasm")+".wasm.zst"]?e.get("wasm"):(e.get("cycles")??(Gt&&!$o?"0":"1"))==="1"&&wt["blender-pc.wasm.zst"]?"blender-pc":"blender"},Ot="5.3/datafiles/fonts/Noto Sans CJK Regular.woff2",Vo=e=>/^(zh|ja|ko)/i.test(e||""),Ht=()=>{const e=new URLSearchParams(location.search).get("cjk");return e==="1"||e!=="0"&&(ot()==="blender-pc"||Bn("cjk_exp")==="1"||Vo(navigator.language))},In=new TextDecoder;function yt(e,t,n){let o=t;const r=t+n;for(;o<r&&e[o]!==0;)o++;return In.decode(e.subarray(t,o))}function qo(e,t){const n=e[t];if(n&128){let r=n&127;for(let i=t+1;i<t+12;i++)r=r*256+e[i];return r}const o=yt(e,t,12).trim();return o?Number.parseInt(o,8):0}function Xo(e){const t=In.decode(e),n={};let o=0;for(;o<t.length;){const r=t.indexOf(" ",o);if(r<0)break;const i=Number.parseInt(t.slice(o,r),10);if(!Number.isFinite(i)||i<=0)break;const l=t.slice(r+1,o+i-1),u=l.indexOf("=");u>=0&&(n[l.slice(0,u)]=l.slice(u+1)),o+=i}return n}function Yo(e,t){const n=yt(e,t,100),o=yt(e,t+345,155);return o?`${o}/${n}`:n}function Jo(e,t){for(let n=t;n<t+512;n++)if(e[n]!==0)return!1;return!0}function Qe(e,t,n){let o="";for(let r=0;r<t.length;r++){const i=r===t.length-1;let l=e.get(o);if(l||(l=new Set,e.set(o,l)),l.add(t[r]),i&&!n)break;o=o?`${o}/${t[r]}`:t[r],i&&!e.has(o)&&e.set(o,new Set)}}function Zo(e){const t=new Map,n=new Map([["",new Set]]);let o=0,r,i;for(;o+512<=e.length&&!Jo(e,o);){const l=String.fromCharCode(e[o+156]||0),u=qo(e,o+124),h=o+512,d=h+u;if(d>e.length)throw new Error("asset-fs: truncated tar");const p=e.subarray(h,d),_=(r?.path??i??Yo(e,o)).replace(/^\.\//,"");r=void 0,i=void 0;const y=_.split("/").filter(Boolean);if(_.startsWith("/")||y.includes(".."))throw new Error(`asset-fs: unsafe path ${_}`);l==="x"?r=Xo(p):l==="L"?i=yt(p,0,p.length):y.length&&(l==="0"||l==="\0"||l==="")?(t.set(y.join("/"),p),Qe(n,y,!1)):y.length&&l==="5"&&Qe(n,y,!0),o=h+Math.ceil(u/512)*512}return{files:t,dirs:n}}const Ue=e=>e.split("/").filter(Boolean).join("/");function Qo(e){return{stat(t){const n=Ue(t),o=e.files.get(n);return o?{size:o.byteLength,isDir:!1}:e.dirs.has(n)?{size:0,isDir:!0}:null},readdir(t){const n=e.dirs.get(Ue(t));if(!n)throw new Error(`asset-fs: no such directory ${t}`);return[...n]},readFile(t){const n=e.files.get(Ue(t));if(!n)throw new Error(`asset-fs: no such file ${t}`);return n instanceof Uint8Array?n:e.disk.slice(n.off,n.off+n.byteLength).arrayBuffer().then(o=>new Uint8Array(o))}}}let Un=!1,ce=null;function De(){if(ce&&ce.fatal){ke.disabled=!0;return}const t=!!(ce&&ce.software)?An.checked:!0;ke.disabled=!Un||!t,!ke.disabled&&!De.auto&&/[?&]autostart=1/.test(location.search)&&(De.auto=!0,setTimeout(()=>void Xt(),0))}function ea(e){ce=e,e.ok?(dn.hidden=!0,pn.hidden=!0):(dn.hidden=!1,zo.innerHTML=e.message,pn.hidden=!e.software),De()}async function ta(){if(!navigator.gpu)return{ok:!1,software:!1,fatal:!0,desc:"",message:"This browser has no <b>WebGPU</b> support, so Blender cannot start. Use a recent Chromium-based browser (Chrome/Edge 113+) with hardware acceleration enabled."};try{const e=await navigator.gpu.requestAdapter();if(e&&void 0,e&&(window.__noDualSrc=!e.features.has("dual-source-blending")),!e)return{ok:!1,software:!1,fatal:!0,desc:"",message:"No <b>WebGPU adapter</b> is available, so Blender cannot start. Enable hardware acceleration / GPU access in your browser and reload."};const t=e.info||{},n=[t.vendor,t.architecture,t.device,t.description].filter(Boolean).join(" | "),o=e.isFallbackAdapter||/swiftshader|software|llvmpipe|lavapipe|basic|warp|microsoft basic/i.test(n);return n&&F("WEBGPU_ADAPTER "+n),o?{ok:!1,software:!0,fatal:!1,desc:n,message:"WebGPU is running on a <b>software renderer</b>"+(n?" (<code>"+n+"</code>)":"")+" — Blender will be <b>extremely slow</b>. For real performance, enable hardware GPU acceleration (Chrome: <code>--enable-unsafe-webgpu --enable-features=Vulkan --ignore-gpu-blocklist</code>)."}:{ok:!0,software:!1,fatal:!1,desc:n,message:""}}catch(e){return{ok:!1,software:!1,fatal:!0,desc:"",message:"WebGPU probe failed ("+(e&&e.message||e)+"). Blender cannot start."}}}An.addEventListener("change",De);ta().then(ea).catch(()=>{});jt("loading");async function wn(e,t,n){const o=wt[e];for(let r=0;;r++){const i=await Fo(e,t,r>0);Wt({phase:"decompressing",percent:1,message:n});try{const l=await Ho(i,o);if(l.length!==o)throw new Error(`size ${l.length} != ${o}`);return l}catch(l){console.warn("bin cache corrupt, refetching",e,String(l));try{await(await caches.open(bt)).delete(e)}catch{}if(V[t].loaded=0,V[t].total=0,r>=1)throw l}}}let le=null,ut=null,Lt=null;const zn=()=>Lt||(Lt=(async()=>{let e=null;try{e=await caches.open(bt)}catch{}let t=e&&await e.match("font-cjk.woff2").catch(()=>null);if(!t){for(let n=0;;n++)try{if(t=await fetch("font-cjk.woff2"),!t.ok)throw new Error("HTTP "+t.status);break}catch(o){if(n>=2)throw o;await new Promise(r=>setTimeout(r,1e3*(n+1)))}e&&await e.put("font-cjk.woff2",t.clone()).catch(()=>{})}return new Uint8Array(await t.arrayBuffer())})().catch(e=>{throw Lt=null,e}));function $t(e){return le.files.has(Ot)?Promise.resolve(!0):(ut||(ut=(async()=>{const t=performance.now(),n=await zn();return le.files.set(Ot,n),Qe(le.dirs,Ot.split("/"),!1),window.__CJK_FONT__={why:e,mb:+(n.length/1048576).toFixed(1),ms:Math.round(performance.now()-t)},console.log("WEB_CJK font loaded",JSON.stringify(window.__CJK_FONT__)),!0})().catch(t=>(ut=null,console.warn("WEB_CJK font failed",String(t)),!1))),ut)}Ht()?zn().catch(()=>{}):setTimeout(async()=>{try{const e=await caches.open(bt);await e.match("font-cjk.woff2")||(await e.add("font-cjk.woff2"),console.log("WEB_CJK font cached (disk)"))}catch(e){console.warn("WEB_CJK cache failed",String(e))}},+(new URLSearchParams(location.search).get("cjkcache_ms")??9e4));if(Gt){const e=document.getElementById("exp-opts"),t=document.getElementById("exp-full"),n=document.getElementById("exp-cjk");e&&wt["blender-pc.wasm.zst"]&&(e.hidden=!1,t.checked=ot()==="blender-pc",n.checked=t.checked||Ht(),n.disabled=t.checked,t.onchange=()=>{_n("full_exp",t.checked);const o=new URL(location.href);o.searchParams.delete("full"),location.replace(o.href)},n.onchange=()=>{_n("cjk_exp",n.checked),n.checked&&le&&$t("option")})}let et,Te;await Promise.all([wn("assets.tar.zst","assets","Decompressing assets").then(e=>{et=e}),wn(ot()+".wasm.zst","wasm","Decompressing Blender").then(e=>{Te=e})]);gt.terminate();le=Zo(et);const Nn=et.length/1048576|0;async function na(e,t,n){const o=performance.now(),r=await navigator.storage.getDirectory(),i="__assets_"+Math.random().toString(36).slice(2,10)+".tar";if(navigator.locks){let d;const p=new Promise(_=>{d=_});navigator.locks.request("tardisk:"+i,()=>(d(),new Promise(()=>{}))).catch(()=>{}),await Promise.race([p,new Promise(_=>setTimeout(_,1e3))])}try{const d=navigator.locks?new Set(((await navigator.locks.query()).held||[]).map(p=>p.name)):null;for await(const[p,_]of r.entries())p===i||!/^__assets(_\w+)?\.tar$/.test(p)||_.kind!=="file"||(d?!d.has("tardisk:"+p):Date.now()-(await _.getFile()).lastModified>6*36e5)&&await r.removeEntry(p).catch(()=>{})}catch{}const l=await r.getFileHandle(i,{create:!0});if(l.createWritable){const d=await l.createWritable();await d.write(e),await d.close()}else{const d="onmessage = async (e) => { try { const r = await navigator.storage.getDirectory(); const h = await (await r.getFileHandle(e.data.name, { create: true })).createSyncAccessHandle(); h.truncate(0); h.write(e.data.bytes, { at: 0 }); h.flush(); h.close(); postMessage('ok'); } catch (x) { postMessage('err ' + x); } };",p=new Worker(URL.createObjectURL(new Blob([d],{type:"text/javascript"}))),_=await new Promise(y=>{p.onmessage=E=>y(E.data),p.postMessage({name:i,bytes:e})});if(p.terminate(),_!=="ok")throw new Error(_)}const u=await l.getFile();if(u.size!==e.length)throw new Error(`tardisk size ${u.size} != ${e.length}`);const h=new Uint8Array(await u.slice(0,512).arrayBuffer());for(let d=0;d<512;d++)if(h[d]!==e[d])throw new Error("tardisk content mismatch");if(n.dead)throw new Error("tardisk cancelled");for(const[d,p]of t.files)p.buffer===e.buffer&&t.files.set(d,{off:p.byteOffset,byteLength:p.byteLength});t.disk=u,F(`tardisk: assets tar on disk (${e.length/1048576|0} MB) in ${Math.round(performance.now()-o)} ms`)}{const e=new URLSearchParams(location.search).get("tardisk"),t=new URLSearchParams(location.search).get("webkit_sim")==="1"||/AppleWebKit/.test(navigator.userAgent)&&!/Chrome|Chromium|CriOS|Edg|Firefox|FxiOS/.test(navigator.userAgent);if(e==="1"||e!=="0"&&t){const n={dead:!1};try{await Promise.race([na(et,le,n),new Promise((o,r)=>setTimeout(()=>r(new Error("timeout")),8e3))]),et=null}catch(o){n.dead=!0,console.warn("tardisk failed, keeping assets in memory:",String(o)),le.disk=null}}}const oa=Qo(le);Ht()&&await $t("start");F(`assets indexed ${le.disk?"on disk":"zero-copy"}: ${Nn} MB · wasm ${Te.length/1048576|0} MB`);Wt({phase:"ready",percent:1,message:"Ready to launch"});jt("ready");Un=!0;De();sessionStorage.getItem("upd_autostart")&&(sessionStorage.removeItem("upd_autostart"),ke.disabled||Xt());if(new URLSearchParams(location.search).has("memstage")){const e=document.createElement("div");e.style.cssText="position:fixed;left:8px;bottom:8px;z-index:99999;background:#000c;color:#fff;font:13px monospace;padding:8px;max-width:520px;white-space:pre-wrap";const t=document.createElement("div");t.textContent=`KROK A: stránka načtena, drží se assets ${le.disk?0:Nn} MB + wasm bajty ${Te.length/1048576|0} MB.
Zapiš paměť procesu této karty (Monitor aktivity), pak klikni B.`;let n=null;const o=(r,i)=>{const l=document.createElement("button");l.textContent=r,l.style.margin="4px 4px 0 0",l.onclick=async()=>{try{await i()}catch(u){t.textContent+=`
CHYBA `+u}},e.appendChild(l)};o("B: compile",async()=>{const r=performance.now();n=await WebAssembly.compile(Te),t.textContent+=`
KROK B: compile hotov za ${Math.round(performance.now()-r)} ms. Zapiš paměť, pak klikni C.`}),o("C: zahodit bajty",async()=>{Te=new Uint8Array(0),await new Promise(r=>setTimeout(r,3e3)),t.textContent+=`
KROK C: bajty zahozeny (modul ${n?"drží":"nemá"}). Zapiš paměť. Pak obnov stránku bez ?memstage a spusť Blender normálně (Launch).`}),e.appendChild(t),document.body.appendChild(e)}if(new URLSearchParams(location.search).get("perf")==="1"){const e=document.createElement("div");e.style.cssText="position:fixed;top:4px;right:4px;z-index:99999;background:rgba(0,0,0,.7);color:#9f9;font:12px/1.35 monospace;padding:4px 8px;border-radius:4px;pointer-events:none;white-space:pre",e.textContent="perf: čekám na snímky…",document.body?document.body.appendChild(e):document.addEventListener("DOMContentLoaded",()=>document.body.appendChild(e));let t=0;new BroadcastChannel("blender-perf").onmessage=n=>{const o=n.data;t=performance.now(),window.__PERF__=o,e.textContent=`${(1e3/o.dt_avg_ms).toFixed(0)} FPS  ${o.dt_avg_ms.toFixed(1)} ms (max ${o.dt_max_ms.toFixed(0)})
submits ${o.submits}  passes ${o.passes}  bindgroups ${o.bindgroups}
WebGPU draw/submit ${o.api_ms.toFixed(1)} ms   immediate bufs ${o.imm_bufs} (${o.imm_kb} KB)
textures ${o.tex} / ${o.tex_mb} MB   wasm heap ${o.heap_mb.toFixed(0)} MB`},setInterval(()=>{t&&performance.now()-t>2500?e.style.opacity=".4":e.style.opacity="1"},1e3)}{const e=document.createElement("div");e.style.cssText="position:fixed;left:50%;bottom:48px;transform:translateX(-50%);z-index:99998;background:rgba(20,20,20,.88);color:#fff;font:14px/1.3 system-ui,sans-serif;padding:8px 16px;border-radius:8px;pointer-events:none;display:none",e.textContent="⏳ Kompiluji shadery… (jen poprvé, může to trvat několik sekund)";const t=()=>document.body.appendChild(e);document.body?t():document.addEventListener("DOMContentLoaded",t);let n=0,o=0;new BroadcastChannel("blender-compile").onmessage=()=>{const r=performance.now();n||(n=r),r-n>700&&(e.style.display="block"),clearTimeout(o),o=setTimeout(()=>{e.style.display="none",n=0,window.__COMPILE_SHOWN__=!1},2500),e.style.display==="block"&&(window.__COMPILE_SHOWN__=!0)}}window.__BGUI__={booted:!1,device:!1,window:!1};const aa=(e,t)=>{if(document.getElementById("gpu-lost"))return;window.__GPU_LOST__=e;const n=document.createElement("div");n.id="gpu-lost",n.style.cssText="position:fixed;left:0;right:0;top:0;z-index:99999;padding:14px 18px;background:#b3261e;color:#fff;font:16px system-ui;text-align:center",n.innerHTML="GPU se odpojila ("+e+"). Obnov stránku — rozdělaná práce je v <code>/opfs/home/_autosave.blend</code> (📁). <button style='margin-left:12px;font-size:16px' onclick='location.reload()'>Obnovit</button>",document.body.appendChild(n)},ra=()=>{if(document.getElementById("blender-quit"))return;window.__BLENDER_QUIT__=!0;const e=document.createElement("div");e.id="blender-quit",e.style.cssText="position:fixed;left:0;right:0;top:0;z-index:99999;padding:14px 18px;background:#444;color:#fff;font:16px system-ui;text-align:center",e.innerHTML="Blender skončil (File ▸ Quit / Ctrl+Q). Uložené soubory v 📁 zůstaly; rozdělaná práce je v <code>/opfs/home/_autosave.blend</code>. <button style='margin-left:12px;font-size:16px' onclick='location.reload()'>Spustit znovu</button>",document.body.appendChild(e)},yn=+(new URLSearchParams(location.search).get("memwarn")||1500);let hn=0;const Dn=new URLSearchParams(location.search).has("memwarn")||new URLSearchParams(location.search).get("ipad")==="1"||navigator.maxTouchPoints>1&&/Macintosh|iPad|iPhone/.test(navigator.userAgent),sa=e=>{try{if(!Dn){window.__HEAP_MB__=Math.round(e);return}e=Math.round(e),window.__HEAP_MB__=e;const t=e>=yn+500?2:e>=yn?1:0;if(t<=hn)return;hn=t;let n=document.getElementById("mem-warn");n||(n=document.createElement("div"),n.id="mem-warn",n.style.cssText="position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:99996;color:#fff;font:15px system-ui,sans-serif;padding:8px 14px;border-radius:8px;max-width:92vw",document.body.appendChild(n)),n.style.background=t===2?"rgba(179,38,30,.95)":"rgba(160,100,0,.95)",n.textContent=(t===2?"⚠️ Paměť "+e+" MB — iPad může tab zabít! ":"Paměť "+e+" MB — blíží se limit iPadu. ")+"Ulož práci (autosave běží) a smaž těžké objekty / sniž Subdivision. ";const o=document.createElement("button");o.textContent="OK",o.style.cssText="margin-left:8px;font-size:15px",o.onclick=()=>{n.style.display="none"},n.append(o),n.style.display="block"}catch{}};new BroadcastChannel("blender-perf").addEventListener("message",e=>{e.data&&e.data.heap_mb&&(sa(e.data.heap_mb),da(e.data))});const tt=new URLSearchParams(location.search),ia=tt.get("memhud")==="1"||tt.get("memhud")!=="0"&&Dn,ca=90,la=+(tt.get("membase")||2250+(Gt&&ot()==="blender-pc"?ca:0)),Mt=+(tt.get("memlimit")||4300);let bn=0;const da=e=>{try{if(!ia)return;const t=Math.round(la+(e.heap_used_mb||0)+(e.tex_mb||0)),n=t/Mt,o=n>=.85?2:n>=.7?1:0;window.__MEMHUD__={est:t,limit:Mt,pct:Math.round(n*100),level:o,used:Math.round(e.heap_used_mb||0),tex:e.tex_mb||0};let r=document.getElementById("mem-hud");r||(r=document.createElement("div"),r.id="mem-hud",r.style.cssText="position:fixed;right:6px;bottom:2px;z-index:99990;font:11px system-ui,sans-serif;padding:1px 6px;border-radius:6px;color:#fff;pointer-events:none;opacity:.85",document.body.appendChild(r)),r.style.background=["rgba(30,110,50,.9)","rgba(160,100,0,.95)","rgba(179,38,30,.95)"][o],r.textContent="RAM ~"+(t/1e3).toFixed(1).replace(".",",")+" / "+(Mt/1e3).toFixed(1).replace(".",",")+" GB"+(o===1?" · ulož, vypni Rendered":"");let i=document.getElementById("mem-hud-warn");if(o===2){if(!i){i=document.createElement("div"),i.id="mem-hud-warn",i.style.cssText="position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99995;background:rgba(179,38,30,.96);color:#fff;font:15px system-ui,sans-serif;padding:8px 14px;border-radius:8px;max-width:92vw",i.append("⚠️ Hrozí pád — ulož práci (autosave právě proběhl) a zjednoduš scénu. ");const u=document.createElement("button");u.textContent="OK",u.style.cssText="margin-left:8px;font-size:15px",u.onclick=()=>{i.style.display="none"},i.append(u),document.body.appendChild(i)}const l=Date.now();try{FS.writeFile("/tmp/mem_red.txt","1")}catch{}if(l-bn>6e4){bn=l;try{FS.writeFile("/tmp/autosave_req.txt","mem-red"),window.__MEMHUD_AS__=(window.__MEMHUD_AS__||0)+1}catch{}}}else i&&i.remove()}catch{}};tt.get("memhud")==="1"&&performance.measureUserAgentSpecificMemory&&setInterval(async()=>{try{window.__UASM_MB__=Math.round((await performance.measureUserAgentSpecificMemory()).bytes/1048576)}catch{}},2e4);const pa=e=>{const t=new Date(Number(e)*1e3),n=t.toLocaleTimeString("cs-CZ",{hour:"2-digit",minute:"2-digit"}),o=document.createElement("div");o.id="restored-note",o.style.cssText="position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:99997;background:rgba(20,50,80,.94);color:#fff;font:15px system-ui,sans-serif;padding:8px 14px;border-radius:8px;max-width:92vw",o.append("↩️ Obnoveno z "+n+" (rozdělaná práce) ");const r=document.createElement("button");r.textContent="Zahodit",r.style.cssText="margin-left:8px;font-size:15px",r.onclick=()=>{const l=new URL(location.href);l.searchParams.set("restore","no"),location.href=l.toString()};const i=document.createElement("button");i.textContent="OK",i.style.cssText="margin-left:6px;font-size:15px",i.onclick=()=>o.remove(),o.append(r,i),document.body.appendChild(o),window.__RESTORED_AT__=Number(e)},ua=()=>{const e=document.createElement("div");e.id="restore-crashed-note",e.style.cssText="position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:99997;background:rgba(110,50,10,.95);color:#fff;font:15px system-ui,sans-serif;padding:8px 14px;border-radius:8px;max-width:92vw",e.append("⚠️ Minule to spadlo — otevřít autosave? ");const t=document.createElement("button");t.textContent="Otevřít",t.style.cssText="margin-left:8px;font-size:15px",t.onclick=()=>{const o=new URL(location.href);o.searchParams.set("restore","auto"),location.href=o.toString()};const n=document.createElement("button");n.textContent="Ne",n.style.cssText="margin-left:6px;font-size:15px",n.onclick=()=>{localStorage.removeItem("restoring"),e.remove()},e.append(t,n),document.body.appendChild(e)},ma=e=>{let t=document.getElementById("saved-note");t||(t=document.createElement("div"),t.id="saved-note",t.style.cssText="position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:99997;background:rgba(20,60,20,.94);color:#fff;font:15px system-ui,sans-serif;padding:8px 14px;border-radius:8px;max-width:92vw",document.body.appendChild(t)),t.innerHTML="",t.append("💾 Uloženo: "+e+" ");const n=document.createElement("button");n.textContent="📁 Stáhnout / složka",n.style.cssText="margin-left:8px;font-size:15px",n.onclick=()=>{t.style.display="none",window.__openFileManager&&window.__openFileManager()},t.append(n),t.style.display="block",clearTimeout(t._t),t._t=setTimeout(()=>{t.style.display="none"},9e3)},Ct=navigator.maxTouchPoints>1&&/Macintosh|iPad/.test(navigator.userAgent)?"ze zařízení":"z počítače",fa=()=>{let e=document.getElementById("mp-note");e||(e=document.createElement("div"),e.id="mp-note",e.style.cssText="position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:99997;background:rgba(90,50,10,.95);color:#fff;font:15px system-ui,sans-serif;padding:8px 14px;border-radius:8px;max-width:92vw",e.textContent="Material Preview je vypnutý (?mp=0) — dostal jsi „MP Lite“ (Solid s texturami, světlem a stíny). Plný MP zapneš odebráním ?mp=0 z adresy.",document.body.appendChild(e)),e.style.display="block",clearTimeout(e._t),e._t=setTimeout(()=>{e.style.display="none"},9e3)},_a=()=>{const e=document.getElementById("import-bar");e&&(e.style.display="none")},wa=()=>{let e=document.getElementById("import-bar");if(!e){e=document.createElement("div"),e.id="import-bar",e.style.cssText="position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:99997;background:rgba(20,50,90,.95);color:#fff;font:15px system-ui,sans-serif;padding:8px 14px;border-radius:8px;max-width:92vw";const t=document.createElement("input");t.type="file",t.multiple=!0,t.id="import-input",t.style.display="none";const n=document.createElement("button");n.id="import-btn",n.textContent="📂 Vybrat soubory "+Ct+"…",n.style.cssText="margin-left:8px;font-size:15px",n.onclick=()=>t.click();const o=async(l,u,h)=>{try{const d=window.Module.FS,p=E=>{let D="";for(const x of E.split("/").filter(Boolean)){D+="/"+x;try{d.mkdir(D)}catch{}}};p("/uploads");let _=null;const y=/\.(blend|obj|fbx|glb|gltf|stl|ply|usd[acz]?|abc|dae|svg|x3d|wrl)$/i;for(const E of l){u.textContent="Nahrávám „"+E.name+"“…";const x="/uploads/"+(E.webkitRelativePath||E.name);p(x.slice(0,x.lastIndexOf("/"))),d.writeFile(x,new Uint8Array(await E.arrayBuffer())),(!_||!y.test(_)&&y.test(x))&&(_=x)}if(_){const E=_.lastIndexOf("/"),D=u===n?[...l].map(x=>x.name).join("	"):"";d.writeFile("/tmp/web_pick.txt",new TextEncoder().encode(_.slice(0,E+1)+`
`+_.slice(E+1)+(D?`
`+D:""))),e.style.display="none"}}catch(d){u.textContent="Chyba: "+(d&&d.message||d);return}u.textContent=h};t.onchange=async()=>{await o(t.files,n,"📂 Vybrat soubory "+Ct+"…"),t.value=""};const r=document.createElement("input");r.type="file",r.id="import-dir-input",r.style.display="none",r.setAttribute("webkitdirectory","");const i=document.createElement("button");i.id="import-dir-btn",i.textContent="📁 Celá složka (model + textury)…",i.style.cssText="margin-left:8px;font-size:15px",i.onclick=()=>r.click(),r.onchange=async()=>{await o(r.files,i,"📁 Celá složka (model + textury)…"),r.value=""},e.append("Soubor "+Ct+": ",n,t,i,r),document.body.appendChild(e)}e.style.display="block"},zt=e=>{Ro(e);const t=/Writing to (\/\S+)|^Saved "([^"]+)"/.exec(e.trim());t&&ma(t[1]||t[2]),/^Blender quit\b/.test(e.trim())&&ra();{const n=/^WEB_RESTORED (\d+)/.exec(e.trim());n&&pa(n[1])}if(/^WEB_CJK_NEED\b/.test(e.trim())&&$t("lang").then(n=>{if(n)try{FS.writeFile("/tmp/cjk_ready.txt","1")}catch{}}),/^WEB_FONT (BAD|ERR)\b/.test(e.trim())&&!document.getElementById("font-bad")){const n=document.createElement("div");n.id="font-bad",n.style.cssText="position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:99998;background:rgba(179,38,30,.96);color:#fff;font:15px system-ui,sans-serif;padding:8px 14px;border-radius:8px;max-width:92vw",n.append("⚠️ UI fonty se nenačetly (chybí text). Obnov stránku — práce je v autosave. ");const o=document.createElement("button");o.textContent="Obnovit",o.style.cssText="margin-left:8px;font-size:15px",o.onclick=()=>location.reload(),n.append(o),document.body.appendChild(n)}if(e.includes("anim stepper: cannot open movie writer")){document.getElementById("movie-bad")?.remove();const n=document.createElement("div");n.id="movie-bad",n.style.cssText="position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:99998;background:rgba(179,38,30,.96);color:#fff;font:15px system-ui,sans-serif;padding:8px 14px;border-radius:8px;max-width:90vw",n.textContent="⚠️ Video se nepodařilo zapsat (soubor nevznikl). Liché rozlišení u H.264 (i v desktopu) nebo kodek, který web nemá (WebM, AV1…)? Zkus sudé rozlišení a MP4/Matroska s H.264.",document.body.appendChild(n),setTimeout(()=>n.remove(),15e3)}{const n=/^DROP_REQ failed (\S+)/.exec(e.trim());if(n&&!document.getElementById("drop-bad")){const o=document.createElement("div");o.id="drop-bad",o.style.cssText="position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:99998;background:rgba(179,38,30,.96);color:#fff;font:15px system-ui,sans-serif;padding:8px 14px;border-radius:8px;max-width:90vw";const r=n[1].split("/").pop(),i=(r.split(".").pop()||"").toLowerCase();o.textContent="⚠️ Soubor "+r+" se nepodařilo importovat."+(/^(usd|usda|usdc|usdz|abc)$/.test(i)?" USD a Alembic web zatím neumí — exportuj z jiného programu jako FBX, glTF nebo OBJ.":""),console.log("WEB_DROP_BAD_BAR shown"),document.body.appendChild(o),setTimeout(()=>o.remove(),15e3)}}{const n=/^(OPEN_REQ|U3_DIRECT) failed (.*)$/.exec(e.trim());if(n&&!document.getElementById("open-bad")){const o=document.createElement("div");o.id="open-bad",o.style.cssText="position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:99998;background:rgba(179,38,30,.96);color:#fff;font:15px system-ui,sans-serif;padding:8px 14px;border-radius:8px;max-width:90vw",o.textContent="⚠️ "+(n[1]==="OPEN_REQ"?"Soubor se nepodařilo otevřít":"Import se nepodařil")+": "+n[2].replace(/^Error:\s*/,"").slice(0,200),console.log("WEB_OPEN_BAD_BAR shown"),document.body.appendChild(o),setTimeout(()=>o.remove(),15e3)}}{const n=/WGPU_FILM deferred write (\S+) ok=0/.exec(e);if(n&&!document.getElementById("write-bad")){const o=document.createElement("div");o.id="write-bad",o.style.cssText="position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:99998;background:rgba(179,38,30,.96);color:#fff;font:15px system-ui,sans-serif;padding:8px 14px;border-radius:8px;max-width:90vw";const r=(n[1].split(".").pop()||"").toUpperCase();o.textContent="⚠️ Obrázek se nepodařilo uložit ("+n[1]+")."+(r==="AVIF"?" AVIF web neumí zapsat.":"")+" Zkus PNG, JPEG, WebP nebo OpenEXR.",document.body.appendChild(o),setTimeout(()=>o.remove(),15e3)}}if(/^RESTORE_AUTO\b/.test(e.trim())&&(localStorage.setItem("restoring","1"),setTimeout(()=>localStorage.removeItem("restoring"),6e4)),/^RESTORE_CRASHED_OFFER\b/.test(e.trim())&&window.__RESTORE_CRASHED__&&!document.getElementById("restore-crashed-note")&&ua(),e.includes("WEB_MP_BLOCKED")&&fa(),e.startsWith("WEB_EXPORT /")&&ka(e.slice(11).trim()),e.includes("WEB_FILE_IMPORT_END")?_a():e.includes("WEB_FILE_IMPORT")&&wa(),e.startsWith("WEB_OPEN_URL ")){const n=e.slice(13).trim();/^https?:\/\//.test(n)&&(window.__LAST_OPEN_URL__=n,window.open(n,"_blank","noopener"))}e.includes("WEBGPU_LOST")&&aa(e.split("WEBGPU_LOST ")[1].split(" ")[0],e.split("WEBGPU_LOST ")[1]),e.includes("WEBGPU_CONTEXT")&&e.includes("real device acquired")&&(window.__BGUI__.device=!0),e.includes("WGPU_FIRST_CONTENT")&&!window.__BGUI__.window&&(window.__BGUI__.window=!0,Mo.classList.add("done"),$.classList.add("ready"))};window.__scan=zt;const $=document.getElementById("canvas");window.__DPR__=Math.min(3,Math.max(1,parseFloat(new URLSearchParams(location.search).get("dpr"))||1));const jn=()=>{if($.width!==window.innerWidth||$.height!==window.innerHeight)try{$.width=window.innerWidth,$.height=window.innerHeight}catch{}};jn();window.addEventListener("resize",jn);window.addEventListener("contextmenu",e=>e.preventDefault());uo($);const Fn=e=>e.preventDefault();$.addEventListener("wheel",Fn,{passive:!1});document.addEventListener("wheel",e=>{for(let t=e.target;t&&t!==document.documentElement;t=t.parentElement)if(t.scrollHeight>t.clientHeight+1&&/auto|scroll/.test(getComputedStyle(t).overflowY))return;e.preventDefault()},{passive:!1});let Xe=1,Kn=0;for(const e of["touchstart","touchend","touchcancel"])$.addEventListener(e,t=>{Kn=t.touches.length},{passive:!0,capture:!0});const Vt=e=>{if(e.preventDefault(),!(Kn>0)){if(e.type==="gesturestart"||typeof e.scale!="number"||!(e.scale>0)){Xe=1;return}if(e.type==="gesturechange")for(;e.scale/Xe>1.2||e.scale/Xe<1/1.2;){const t=e.scale>Xe;Xe*=t?1.2:1/1.2,$.dispatchEvent(new WheelEvent("wheel",{deltaY:t?-100:100,clientX:e.clientX,clientY:e.clientY,bubbles:!0,cancelable:!0}))}}};$.addEventListener("gesturestart",Vt);$.addEventListener("gesturechange",Vt);$.addEventListener("gestureend",Vt);$.addEventListener("mousedown",e=>{e.button===1&&e.preventDefault()});$.addEventListener("dragstart",Fn);const vt=e=>!!e&&(e.tagName==="INPUT"||e.tagName==="TEXTAREA"||e.tagName==="SELECT"||e.isContentEditable),ya=new Set(["Tab"," ","Spacebar","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","PageUp","PageDown","Home","End","Backspace","/"]),ft=new Map,Wn=e=>e.altKey||!/^Key[A-Z]$/.test(e.code)||!/^[a-zA-Z]$/.test(e.key)?e.code:"Key"+e.key.toUpperCase(),ha=new Set(["KeyR","KeyT","KeyW","KeyN","KeyQ","KeyL","KeyH","KeyM","Tab"]);let nt=!1;const gn=(e,t,n,o,r,i)=>window.dispatchEvent(new KeyboardEvent(e,{code:t,key:n,bubbles:!0,cancelable:!0,ctrlKey:!0,shiftKey:o,altKey:r,repeat:!!i})),ba=()=>{nt&&(nt=!1,window.dispatchEvent(new KeyboardEvent("keyup",{code:"ControlLeft",key:"Control",bubbles:!0,cancelable:!0})))};window.addEventListener("keydown",e=>{if(!window.Module||!e.isTrusted||vt(document.activeElement))return;if(e.code==="MetaLeft"||e.code==="MetaRight"){e.stopImmediatePropagation();return}if(!e.metaKey||e.ctrlKey||!e.code||ha.has(e.code))return;e.stopImmediatePropagation(),e.code!=="KeyV"&&e.preventDefault(),nt||(nt=!0,window.dispatchEvent(new KeyboardEvent("keydown",{code:"ControlLeft",key:"Control",ctrlKey:!0,bubbles:!0,cancelable:!0})));const t=Wn(e);gn("keydown",t,e.key,e.shiftKey,e.altKey,e.repeat),setTimeout(()=>gn("keyup",t,e.key,e.shiftKey,e.altKey),40)},{capture:!0});window.addEventListener("keyup",e=>{if(e.isTrusted){if(e.code==="MetaLeft"||e.code==="MetaRight"){e.stopImmediatePropagation(),setTimeout(ba,60);return}e.metaKey&&nt&&e.stopImmediatePropagation()}},{capture:!0});window.addEventListener("keydown",e=>{if(!window.Module||!e.isTrusted||vt(document.activeElement))return;const t=Wn(e);t!==e.code&&(e.stopImmediatePropagation(),e.preventDefault(),ft.set(e.code,t),window.dispatchEvent(new KeyboardEvent("keydown",{code:t,key:e.key,bubbles:!0,cancelable:!0,ctrlKey:e.ctrlKey,shiftKey:e.shiftKey,altKey:e.altKey,metaKey:e.metaKey,repeat:e.repeat})))},{capture:!0});window.addEventListener("keyup",e=>{if(!e.isTrusted||!ft.has(e.code))return;const t=ft.get(e.code);ft.delete(e.code),e.stopImmediatePropagation(),window.dispatchEvent(new KeyboardEvent("keyup",{code:t,key:e.key,bubbles:!0,cancelable:!0,ctrlKey:e.ctrlKey,shiftKey:e.shiftKey,altKey:e.altKey,metaKey:e.metaKey}))},{capture:!0});window.addEventListener("keydown",e=>{window.Module&&(vt(document.activeElement)||(e.ctrlKey||e.metaKey)&&!e.altKey&&(e.key==="v"||e.key==="V")||(e.ctrlKey||e.metaKey||ya.has(e.key)||/^F([1-9]|1[0-2])$/.test(e.key)||e.altKey&&/^[a-zA-Z]$/.test(e.key))&&e.preventDefault())},{capture:!0});window.addEventListener("paste",e=>{if(!window.Module||!Module.ccall||vt(document.activeElement))return;const t=e.clipboardData&&e.clipboardData.getData("text/plain");if(typeof t=="string")try{Module.ccall("blender_web_set_clipboard",null,["string"],[t])}catch{}},!0);const Ie=new Map;window.addEventListener("keydown",e=>{e.isTrusted&&Ie.set(e.code,{code:e.code,key:e.key,keyCode:e.keyCode})},!0);window.addEventListener("keyup",e=>{Ie.delete(e.code)},!0);const Gn=()=>{for(const e of Ie.values())window.dispatchEvent(new KeyboardEvent("keyup",{code:e.code,key:e.key,keyCode:e.keyCode,bubbles:!0,cancelable:!0}));Ie.size&&F("KEYS_RELEASED_ON_BLUR "+[...Ie.keys()].join(",")),Ie.clear()};window.addEventListener("blur",Gn);document.addEventListener("visibilitychange",()=>{document.hidden&&Gn()});if(new URLSearchParams(location.search).get("mouserelease")!=="0"){const e=new Set,t={0:1,1:4,2:2,3:8,4:16};let n=0,o=0;const r=(l,u,h)=>{e.delete(l);const d=`H32_RELEASE why=${u} button=${l} target=${h?h.id||h.tagName:"-"}`;console.log(d),h&&(h.id||h.tagName),$.dispatchEvent(new MouseEvent("mouseup",{bubbles:!0,cancelable:!0,view:window,clientX:n,clientY:o,button:l,buttons:0}))},i=l=>{for(const u of[...e])r(u,l)};$.addEventListener("mousedown",l=>{l.isTrusted&&(e.add(l.button),n=l.clientX,o=l.clientY)},!0),window.addEventListener("mouseup",l=>{l.isTrusted&&(n=l.clientX,o=l.clientY,l.target===$?e.delete(l.button):e.has(l.button)&&r(l.button,"offcanvas",l.target))},!0),window.addEventListener("mousemove",l=>{if(l.isTrusted){n=l.clientX,o=l.clientY;for(const u of[...e])l.buttons&t[u]||r(u,"move_nobtn",l.target)}},!0),window.addEventListener("pointercancel",l=>{l.isTrusted&&l.pointerType==="mouse"&&i("pointercancel")},!0),window.addEventListener("blur",()=>i("blur")),document.addEventListener("visibilitychange",()=>{document.hidden&&i("hidden")})}const xt="/mnt",ga=(e,t)=>new Promise((n,o)=>{const r=indexedDB.open("blender-localmount",1);r.onupgradeneeded=()=>{const i=r.result;i.objectStoreNames.contains("handles")||i.createObjectStore("handles",{keyPath:"key"})},r.onsuccess=()=>{const l=r.result.transaction("handles","readwrite");l.objectStore("handles").put({key:e,handle:t}),l.objectStore("handles").put({key:"current",handle:t}),l.oncomplete=()=>n(),l.onerror=()=>o(l.error)},r.onerror=()=>o(r.error)}),vn=e=>new Promise(t=>{const n=indexedDB.open("blender-localmount",1);n.onupgradeneeded=()=>{const o=n.result;o.objectStoreNames.contains("handles")||o.createObjectStore("handles",{keyPath:"key"})},n.onsuccess=()=>{try{const o=n.result.transaction("handles").objectStore("handles").get(e);o.onsuccess=()=>t(o.result?o.result.handle:null),o.onerror=()=>t(null)}catch{t(null)}},n.onerror=()=>t(null)}),xn=new BroadcastChannel("localdir-perm");xn.onmessage=async e=>{const t=e.data;if(!t||t.type!=="request")return;let n=!1;try{const o=await vn(t.mountPoint)||await vn("current");if(o&&o.requestPermission){let r=await o.queryPermission({mode:"readwrite"});r!=="granted"&&(r=await o.requestPermission({mode:"readwrite"})),n=r==="granted"}}catch(o){F("localdir readwrite promotion failed: "+(o&&o.message||o))}xn.postMessage({type:"response",id:t.id,granted:n})};async function va(e){const t=[],n=async(o,r)=>{for await(const[i,l]of o.entries()){const u=r?r+"/"+i:i;l.kind==="directory"?(t.push("D	"+u),await n(l,u)):t.push("F	"+u)}};return await n(e,""),t}const En=new Set,Hn=new Map;let ze=!1;const $n=(()=>{try{return window.self!==window.top}catch{return!0}})(),Nt=!!window.showDirectoryPicker&&!$n&&new URLSearchParams(location.search).get("webkit_sim")!=="1";if($n){const e=document.createElement("a");e.id="open-new-window",e.href=location.href,e.target="_blank",e.rel="noopener",e.textContent="↗ Otevřít v novém okně",e.style.cssText="position:fixed;right:8px;bottom:8px;z-index:900;padding:6px 10px;border-radius:6px;background:#222c;color:#ddd;font:13px system-ui,sans-serif;text-decoration:none;",document.addEventListener("DOMContentLoaded",()=>document.body.appendChild(e)),document.readyState!=="loading"&&document.body.appendChild(e)}async function qt(){const e=await window.showDirectoryPicker({mode:"read"}),t=xt+"/"+e.name;if(!En.has(e.name)){await ga(t,e);const n=await va(e);Hn.set(e.name,n.filter(i=>i.startsWith("F	")&&!i.includes("/")&&/\.blend$/i.test(i)).map(i=>i.slice(2)));const o=window.Module.ccall("wasmfs_mount_localdir","number",["string","string"],[t,n.join(`
`)]);if(o!==0)throw new Error("mount spawn failed ("+o+")");let r=0;for(let i=0;i<300&&r===0;i++)await new Promise(l=>setTimeout(l,50)),r=window.Module.ccall("wasmfs_localdir_mount_status","number",[],[]);if(r!==1)throw new Error("mount did not complete (status "+r+")");En.add(e.name),F("mounted "+n.length+" entries at "+t)}return t}function xa(){return new Promise(e=>{const t=document.createElement("div");t.style.cssText="position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.6);font:14px system-ui,sans-serif;color:#ddd;";const n=document.createElement("div");n.id="localdir-dropzone",n.style.cssText="width:440px;max-width:86vw;padding:26px;border-radius:10px;background:#1c1c1c;border:2px dashed #555;text-align:center;transition:border-color .12s,background .12s;",n.innerHTML="<div style='font-size:17px;font-weight:600;margin-bottom:8px'>Open a folder</div><div style='color:#aaa;line-height:1.5'>Your browser doesn't support the folder picker.<br><b>Drag &amp; drop a folder here</b> to open it.<br>(iPad: choose a file instead)</div><button id='dz-files' style='margin-top:14px;padding:12px 22px;border:0;border-radius:8px;background:#e87d0d;color:#111;font:600 16px system-ui;cursor:pointer'>Choose file(s)…</button><input id='dz-input' type='file' multiple style='display:none'><div id='dz-status' style='margin-top:14px;color:#e87d0d;min-height:18px'></div><button id='dz-cancel' style='margin-top:16px;padding:6px 16px;border:0;border-radius:5px;background:#333;color:#ddd;cursor:pointer'>Cancel</button>",t.appendChild(n),document.body.appendChild(t);const o=n.querySelector("#dz-status");let r=!1;const i=d=>{r||(r=!0,t.remove(),e(d))};n.querySelector("#dz-cancel").onclick=()=>i(null);const l=n.querySelector("#dz-input");n.querySelector("#dz-files").onclick=()=>l.click();const u=async d=>{try{const p=window.Module.FS;try{p.mkdir("/uploads")}catch{}for(const y of d)o.textContent="Loading “"+y.name+"”…",p.writeFile("/uploads/"+y.name,new Uint8Array(await y.arrayBuffer()));const _=[...d];_.length===1&&/\.blend$/i.test(_[0].name)?i("file:/uploads/"+_[0].name):_.length&&i("/uploads")}catch(p){o.textContent="Failed: "+(p&&p.message||p)}};l.onchange=()=>u(l.files),t.addEventListener("click",d=>{d.target===t&&i(null)});const h=d=>{n.style.borderColor=d?"#e87d0d":"#555",n.style.background=d?"#242018":"#1c1c1c"};["dragenter","dragover"].forEach(d=>n.addEventListener(d,p=>{p.preventDefault(),p.stopPropagation(),h(!0)})),["dragleave","dragend"].forEach(d=>n.addEventListener(d,p=>{p.preventDefault(),h(!1)})),n.addEventListener("drop",async d=>{d.preventDefault(),d.stopPropagation(),h(!1);const p=d.dataTransfer&&d.dataTransfer.items;let _=null;for(let y=0;p&&y<p.length;y++){const E=p[y].webkitGetAsEntry&&p[y].webkitGetAsEntry();if(E&&E.isDirectory){_=E;break}}if(!_){d.dataTransfer.files.length?u(d.dataTransfer.files):o.textContent="Please drop a folder or a file.";return}try{o.textContent="Reading “"+_.name+"”…";const y=await Ea(_);i(y)}catch(y){o.textContent="Failed: "+(y&&y.message||y)}})})}const kn=1;async function Ea(e){const t=xt+"/"+e.name,n=d=>new Promise((p,_)=>{const y=d.createReader(),E=[],D=()=>y.readEntries(x=>{if(!x.length)return p(E);E.push(...x),D()},_);D()}),o=d=>new Promise((p,_)=>d.file(p,_)),r=new Map,i=new Map([["",new Set]]),l=async(d,p)=>{for(const _ of await n(d)){const y=p?p+"/"+_.name:_.name,E=y.split("/").filter(Boolean);_.isDirectory?(Qe(i,E,!0),await l(_,y)):(r.set(y,_),Qe(i,E,!1))}};await l(e,"");const u={async stat(d){const p=Ue(d),_=r.get(p);return _?{size:(await o(_)).size,isDir:!1}:i.has(p)?{size:0,isDir:!0}:null},readdir(d){const p=i.get(Ue(d));if(!p)throw new Error(`drop-fs: no such directory ${d}`);return[...p]},async readFile(d){const p=r.get(Ue(d));if(!p)throw new Error(`drop-fs: no such file ${d}`);const _=await o(p);return new Uint8Array(await _.arrayBuffer())}};Module.geckoProviders=Module.geckoProviders||{},Module.geckoProviders[kn]=u;const h=window.Module.ccall("blender_web_mount_provider","number",["number","string"],[kn,t]);if(h!==0)throw new Error("provider mount failed ("+h+")");return F("mounted "+r.size+" files at "+t+" (drag-drop, on-demand)"),t}window.__blenderSaveHook=async()=>{if(!ze&&!(!window.Module||!window.Module.ccall)){ze=!0;try{const e=await qt();e&&window.Module.ccall("blender_web_file_save_at",null,["string"],[e+"/"])}catch(e){e&&e.name==="AbortError"||F("Save folder pick failed: "+(e&&e.message||e))}finally{ze=!1}}};window.__blenderSaveDownload=e=>{try{const t=window.Module.FS.readFile(e),n=e.split("/").pop()||"untitled.blend",o=new Blob([t],{type:"application/octet-stream"}),r=URL.createObjectURL(o),i=document.createElement("a");i.href=r,i.download=n,document.body.appendChild(i),i.click(),i.remove(),setTimeout(()=>URL.revokeObjectURL(r),15e3);try{window.Module.FS.unlink(e)}catch{}F("downloaded "+n+" ("+t.length+" bytes)")}catch(t){F("save download failed: "+(t&&t.message||t))}};const Ne=new Map,ka=e=>{Ne.set(e,Date.now()),clearTimeout(Ne._t),Ne._t=setTimeout(Sa,800)},Ta=e=>{const t=window.Module.FS.readFile(e),n=document.createElement("a"),o=URL.createObjectURL(new Blob([t],{type:"application/octet-stream"}));n.href=o,n.download=e.split("/").pop()||"export",document.body.appendChild(n),n.click(),n.remove(),setTimeout(()=>URL.revokeObjectURL(o),15e3),F("downloaded "+n.download+" ("+t.length+" bytes)")},Sa=()=>{let e=document.getElementById("export-bar");e||(e=document.createElement("div"),e.id="export-bar",e.style.cssText="position:fixed;left:50%;top:52px;transform:translateX(-50%);z-index:99997;background:rgba(20,60,20,.95);color:#fff;font:15px system-ui,sans-serif;padding:8px 14px;border-radius:8px;max-width:92vw",document.body.appendChild(e)),e.innerHTML="";const t=window.Module.FS,n=[...Ne.keys()].filter(r=>{try{return t.stat(r).size>0}catch{return!1}});if(!n.length){e.style.display="none";return}e.append("💾 Export hotový: ");for(const r of n.slice(0,6)){const i=document.createElement("button");i.className="export-dl",i.dataset.path=r,i.textContent="⬇ Stáhnout "+r.split("/").pop(),i.style.cssText="margin:0 4px;font-size:15px",i.onclick=()=>{try{Ta(r)}catch(l){i.textContent="Chyba: "+(l&&l.message||l)}},e.append(i)}n.length>6&&e.append("+"+(n.length-6)+" dalších ");const o=document.createElement("button");o.textContent="✕",o.style.cssText="margin-left:8px;font-size:15px",o.onclick=()=>{Ne.clear(),e.style.display="none"},e.append(o),e.style.display="block",Ne.clear()};function Pa(){return new Promise(e=>{const t=document.createElement("div");t.id="open-chooser",t.style.cssText="position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.6);font:14px system-ui,sans-serif;color:#ddd;",t.innerHTML="<div style='width:460px;max-width:88vw;padding:24px;border-radius:10px;background:#1c1c1c;text-align:center'><div style='font-size:17px;font-weight:600;margin-bottom:10px'>Otevřít .blend</div><div style='color:#aaa;line-height:1.5'>Vyber <b>SLOŽKU</b>, ve které je tvůj .blend (Blender pak uvidí celou složku i s texturami).</div><button id='oc-folder' style='margin-top:16px;padding:12px 22px;border:0;border-radius:8px;background:#e87d0d;color:#111;font:600 16px system-ui;cursor:pointer'>Vybrat složku…</button><div style='margin-top:14px;color:#aaa'>nebo</div><button id='oc-file' style='margin-top:10px;padding:10px 20px;border:0;border-radius:8px;background:#333;color:#ddd;font:15px system-ui;cursor:pointer'>Jen jeden soubor…</button><div style='margin-top:6px;color:#888;font-size:12px'>(textury vedle souboru se nenačtou)</div><div><button id='oc-cancel' style='margin-top:16px;padding:6px 16px;border:0;border-radius:5px;background:#2a2a2a;color:#ddd;cursor:pointer'>Zrušit</button></div></div>",document.body.appendChild(t);const n=o=>{t.remove(),e(o)};t.querySelector("#oc-folder").onclick=()=>n("folder"),t.querySelector("#oc-file").onclick=()=>n("file"),t.querySelector("#oc-cancel").onclick=()=>n(null),t.addEventListener("click",o=>{o.target===t&&n(null)})})}function Vn(){return new Promise(e=>{const t=document.createElement("input");t.type="file",t.accept=".blend",t.id="open-single-input",t.style.display="none",document.body.appendChild(t),t.addEventListener("cancel",()=>{t.remove(),e(null)}),t.onchange=async()=>{const n=t.files[0];if(t.remove(),!n)return e(null);const o=window.Module.FS;try{o.mkdir("/uploads")}catch{}o.writeFile("/uploads/"+n.name,new Uint8Array(await n.arrayBuffer())),e("file:/uploads/"+n.name)},t.click()})}const Ra=new URLSearchParams(location.search).get("openchooser")==="1";async function Oa(){try{const[e]=await window.showOpenFilePicker({multiple:!1,types:[{description:"Blender .blend",accept:{"application/x-blender":[".blend"]}}]}),t=await e.getFile(),n=window.Module.FS;try{n.mkdir("/uploads")}catch{}return n.writeFile("/uploads/"+t.name,new Uint8Array(await t.arrayBuffer())),"file:/uploads/"+t.name}catch(e){return e&&e.name==="AbortError"?null:(F("showOpenFilePicker failed, fallback: "+(e&&e.message||e)),Vn())}}function La(){let e=document.getElementById("open-folder-offer");e&&e.remove(),e=document.createElement("div"),e.id="open-folder-offer",e.style.cssText="position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:99997;background:rgba(20,50,90,.95);color:#fff;font:15px system-ui,sans-serif;padding:8px 14px;border-radius:8px;max-width:92vw",e.append("Chybí textury? ");const t=document.createElement("button");t.id="open-folder-btn",t.textContent="📁 Otevřít celou složku…",t.style.cssText="margin-left:8px;font-size:15px",t.onclick=async()=>{e.remove();try{const o=await qt();o&&window.Module.ccall("blender_web_file_open_at",null,["string"],[o+"/"])}catch(o){o&&o.name==="AbortError"||F("folder pick failed: "+(o&&o.message||o))}};const n=document.createElement("button");n.textContent="✕",n.style.cssText="margin-left:6px;font-size:15px",n.onclick=()=>e.remove(),e.append(t,n),document.body.appendChild(e),setTimeout(()=>e.remove(),2e4)}function qn(e){const t=window.Module.FS;let n="0";try{n=new TextDecoder().decode(t.readFile("/tmp/dirty.txt"))}catch{}n==="1"&&!window.confirm("Aktuální scéna má neuložené změny. Otevřít soubor a změny zahodit?")||(t.writeFile("/tmp/open_req.txt",e),F("open .blend directly: "+e))}try{history.pushState({blender:1},""),window.addEventListener("popstate",()=>{let e="0";try{e=new TextDecoder().decode(window.Module.FS.readFile("/tmp/dirty.txt"))}catch{}e!=="1"||window.confirm("Odejít z Blenderu? Neuložené změny se ztratí.")?history.back():history.pushState({blender:1},"")})}catch{}const Xn=e=>!!e.dataTransfer&&[...e.dataTransfer.types||[]].includes("Files");window.addEventListener("dragover",e=>{Xn(e)&&e.preventDefault()});window.addEventListener("drop",async e=>{if(!Xn(e))return;e.preventDefault();const t=[...e.dataTransfer.files];if(!t.length||!window.Module||!window.Module.FS)return;const n=window.Module.FS;try{n.mkdir("/uploads")}catch{}for(const o of t)n.writeFile("/uploads/"+o.name,new Uint8Array(await o.arrayBuffer()));F("dropped "+t.map(o=>o.name).join(", ")),t.length===1&&/\.blend$/i.test(t[0].name)?qn("/uploads/"+t[0].name):n.writeFile("/tmp/drop_req.txt",t.map(o=>"/uploads/"+o.name).join(`
`))});window.__blenderFileOpenHook=async()=>{if(!ze&&!(!window.Module||!window.Module.ccall)){ze=!0;try{let e=null;if(Nt&&!Ra)e=await Oa(),e&&La();else if(Nt){const t=await Pa();if(t==="folder"){e=await qt();const n=Hn.get(e.slice(xt.length+1))||[];n.length===1&&(e="file:"+e+"/"+n[0])}else t==="file"&&(e=await Vn())}else e=await xa();e&&e.startsWith("file:")?qn(e.slice(5)):e&&window.Module.ccall("blender_web_file_open_at",null,["string"],[e+"/"])}catch(e){e&&e.name==="AbortError"||F("File ▸ Open mount failed: "+(e&&e.message||e))}finally{ze=!1}}};const Tn=new URLSearchParams(location.search).get("safe")==="1";function Ma(){const e=+(window.__WATCHDOG_MS||45e3);setTimeout(()=>{if(window.__BGUI__.window||document.getElementById("start-hang"))return;const t=document.createElement("div");t.id="start-hang",t.style.cssText="position:fixed;left:0;right:0;top:0;z-index:99999;padding:14px 18px;background:#8a5a00;color:#fff;font:16px system-ui;text-align:center",t.innerHTML=`Start trvá nezvykle dlouho. Po pádu může iPad držet zámek souborů: <b>zavři tento tab úplně</b> (přepínač aplikací) a otevři stránku znovu. <button style='margin-left:12px;font-size:16px' onclick="location.search='?safe=1'">Spustit bez ukládání</button>`,document.body.appendChild(t);const n=setInterval(()=>{window.__BGUI__.window&&(t.remove(),clearInterval(n))},1e3)},e)}async function Xt(){await window.__swCheck,window.__blenderStarted=!0;{const f=sessionStorage.getItem("upd_note");if(f){sessionStorage.removeItem("upd_note");const m=document.createElement("div");m.id="upd-note",m.style.cssText="position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:99996;background:rgba(20,60,20,.94);color:#fff;font:15px system-ui,sans-serif;padding:8px 14px;border-radius:8px;max-width:92vw",m.textContent="✅ Aktualizováno"+((document.getElementById("build-version")||{}).textContent?" na "+document.getElementById("build-version").textContent:"")+(f==="saved"?" · práce se obnoví":""),document.body.appendChild(m),setTimeout(()=>m.remove(),4e3)}}if(ce&&ce.fatal){console.error(ce.message.replace(/<[^>]+>/g,""));return}ce&&ce.software&&console.warn("WebGPU is using a SOFTWARE renderer — Blender will be extremely slow."),jt("console"),ke.disabled=!0,ke.textContent="Starting…",Ma();const e=(new URLSearchParams(location.search).get("shadowpool")||"128").replace(/[^0-9]/g,"")||"128",t=(new URLSearchParams(location.search).get("autosave")||"30").replace(/[^0-9]/g,"")||"30",n=new URLSearchParams(location.search).get("restore"),o=localStorage.getItem("restoring")==="1"&&n!=="auto"&&n!=="ask",r=(()=>{if(o)return"crashed";const f=n;return f==="no"||f==="ask"||f==="auto"?f:new URLSearchParams(location.search).get("auto")||window.__BARGS?"ask":"auto"})();o&&(window.__RESTORE_CRASHED__=!0);const i=navigator.maxTouchPoints>1&&/Macintosh|iPad/.test(navigator.userAgent)||new URLSearchParams(location.search).get("ipad")==="1",l=(new URLSearchParams(location.search).get("undomem")||(i?"256":"300")).replace(/[^0-9]/g,"")||"300",u=(new URLSearchParams(location.search).get("undosteps")||(i?"16":"")).replace(/[^0-9]/g,""),h=new URLSearchParams(location.search).get("resetprefs")==="1"?"1":"0",d=(new URLSearchParams(location.search).get("uiscale")||"").replace(/[^0-9.]/g,""),p=new URLSearchParams(location.search),_=p.get("ipad")==="1"||p.get("ipad")!=="0"&&navigator.maxTouchPoints>1&&/Macintosh|iPad/.test(navigator.userAgent),y=_&&p.get("mp")==="0"?"1":"0",E=p.get("mplite")==="1"||_&&p.get("mp")!=="0"?"1":"0",D=(p.get("mppx")||"2").replace(/[^0-9]/g,"")||"2",x=`import bpy
from bpy.app.handlers import persistent
def _cap_pool():
    try:
        for sc in bpy.data.scenes: sc.eevee.shadow_pool_size = '${e}'
    except Exception as e: print('shadowpool', e)
def _cap_pool_opened():
    # iPad: soubor otevřený z disku nese 512 MB shadow pool (+384 MB) → zastropovat jen když je větší než cíl
    try:
        cap = int('${e}')
        for sc in bpy.data.scenes:
            if int(sc.eevee.shadow_pool_size) > cap:
                sc.eevee.shadow_pool_size = '${e}'; print('SHADOWPOOL capped')
    except Exception as e: print('shadowpool', e)
@persistent
def _on_new(*a):
    if not bpy.data.filepath: _cap_pool()
    elif '${y}' == '1' and '${p.get("shadowpool")||""}' == '': _cap_pool_opened()
# Preferences: --factory-startup nečte userpref a na webu není „quit“, který by je uložil → UI scale, navigace,
# klávesové zkratky apod. se po každém načtení stránky ztrácely. Načíst při startu, ukládat při změně.
import os as _os
_UP = bpy.utils.user_resource('CONFIG') + '/userpref.blend'
try:
    if '${h}' == '1' and _os.path.exists(_UP): _os.remove(_UP); print('USERPREF reset')
    if _os.path.exists(_UP): bpy.ops.wm.read_userpref(); print('USERPREF loaded')
except Exception as e: print('USERPREF load ERR', e)
try:
    if '${d}': bpy.context.preferences.view.ui_scale = max(0.5, min(3.0, float('${d}'))); print('UISCALE set ${d}', flush=True)
except Exception as e: print('UISCALE ERR', e)
# Undo paměť: každý undo krok s velkou změnou meshe drží plnou kopii (fuzz: halda 1→3,7 GB za 40 těžkých kroků).
# iPad to nepřežije → výchozí limit ${l} MB (Preferences ▸ System ▸ Undo Memory Limit; ?undomem=0 = bez limitu).
try:
    # 300 = náš dřívější výchozí (uložený v Preferences) → na iPadu ho přepsat na nový výchozí
    _ul = bpy.context.preferences.edit.undo_memory_limit
    if float('${l}') > 0 and (_ul == 0 or (_ul == 300 and int('${l}') != 300)): bpy.context.preferences.edit.undo_memory_limit = int(float('${l}'))
    # výchozí 32 kroků → na iPadu 16 (jen když uživatel počet nezměnil)
    if '${u}' and bpy.context.preferences.edit.undo_steps == 32: bpy.context.preferences.edit.undo_steps = int('${u}')
except Exception as e: print('UNDOMEM ERR', e)
# H7: na iPadu zatím Material Preview/Rendered shazuje GPU → místo toho Solid „MP Lite“ (H22a) + hláška (JS ji zachytí z WEB_MP_BLOCKED).
def _mp_lite_colors(*a):
    # H22g: Workbench kreslí barvu Viewport Display (diffuse_color), ne Base Color z uzlů → u výchozí šedé ji vezmi z Principled BSDF.
    try:
        for m in bpy.data.materials:
            if not m.use_nodes or not m.node_tree or tuple(round(c, 3) for c in m.diffuse_color) != (0.8, 0.8, 0.8, 1.0): continue
            bsdf = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if not bsdf: continue
            bc = bsdf.inputs['Base Color']
            if bc.is_linked: continue
            m.diffuse_color = tuple(bc.default_value)
            m.metallic = bsdf.inputs['Metallic'].default_value; m.roughness = bsdf.inputs['Roughness'].default_value
    except Exception as e: print('MPLITE_COLORS ERR', e)
def _mp_guard():
    try:
        for win in bpy.context.window_manager.windows:
            for a in win.screen.areas:
                if a.type == 'VIEW_3D':
                    for sp in a.spaces:
                        if sp.type == 'VIEW_3D' and sp.shading.type in {'MATERIAL', 'RENDERED'}:
                            _mp_lite_colors()
                            sh = sp.shading; sh.type = 'SOLID'
                            # H22a „MP Lite“: Workbench s texturami z materiálů, studiové světlo, bez EEVEE
                            sh.light = 'STUDIO'; sh.color_type = 'TEXTURE'; sh.show_specular_highlight = True
                            sh.show_shadows = True; sh.show_cavity = True; sh.use_dof = False
                            print('WEB_MP_BLOCKED', flush=True)
    except Exception as e: print('MPGUARD ERR', e)
    return 0.5
if '${y}' == '1': bpy.app.timers.register(_mp_guard, first_interval=1.0, persistent=True)
# H24: bl_pkg (Extensions ▸ Install from Disk / Install) spouští blender_ext.py jako podproces → na webu OSError 138
# (emscripten nepodporuje procesy). Nahraď command_output_from_json_0 verzí, která CLI spustí V PROCESU a vrátí stejné zprávy.
def _bl_pkg_inproc(args, use_idle, *, python_args):
    import io, json, contextlib
    import bl_pkg.bl_extension_utils as U
    E = U._web_ext
    buf = io.StringIO(); code = 1
    import shutil
    _o_rename, _o_replace = _os.rename, _os.replace
    def _mv(src, dst, *a, _orig=_o_rename, **k):
        # OPFS (wasmfs) neumí přejmenovat adresář („Resource busy“) → zkopíruj a smaž.
        try: return _orig(src, dst, *a, **k)
        except OSError:
            if _os.path.isdir(src):
                shutil.copytree(src, dst); shutil.rmtree(src)
            else:
                shutil.copy2(src, dst); _os.remove(src)
    _os.rename = _os.replace = _mv
    try:
        with contextlib.redirect_stdout(buf):
            code = E.main([*args, '--output-type=JSON_0'])
    except SystemExit as e: code = e.code
    except BaseException as e:
        buf.write(json.dumps(['ERROR', 'blender_ext in-process: ' + repr(e)]) + chr(0))
    finally:
        _os.rename, _os.replace = _o_rename, _o_replace
    msgs = []
    for part in buf.getvalue().split(chr(0)):
        if part.strip():
            j = json.loads(part); msgs.append((j[0], j[1]))
    print('BL_PKG inproc', args[0] if args else '', 'exit', code, 'msgs', len(msgs), flush=True)
    for m in msgs: print('BL_PKG msg', str(m)[:130], flush=True)
    yield msgs
def _patch_bl_pkg():
    try:
        import importlib.util, sys as _sys
        import bl_pkg.bl_extension_utils as U
        if getattr(U, '_web_ext', None) is not None: return None
        path = _os.path.join(U.BASE_DIR, 'cli', 'blender_ext.py')
        spec = importlib.util.spec_from_file_location('blender_ext_inproc', path)
        mod = importlib.util.module_from_spec(spec); _sys.modules['blender_ext_inproc'] = mod; spec.loader.exec_module(mod)
        U._web_ext = mod; U.command_output_from_json_0 = _bl_pkg_inproc
        print('BL_PKG patched (in-process blender_ext)', flush=True)
        return None
    except ImportError: return 2.0
    except Exception as e:
        print('BL_PKG patch ERR', e, flush=True); return None
bpy.app.timers.register(_patch_bl_pkg, first_interval=1.0, persistent=True)
# H19: import operátory (File ▸ Import, Image ▸ Open, Append…) otevřou vnitřní file browser, který vidí jen wasm FS.
# Pokud takový browser vznikne, řekni stránce (WEB_FILE_IMPORT → tlačítko „Vybrat soubory z počítače“); stránka nahraje
# soubory do /uploads a zapíše /tmp/web_pick.txt (adresář + jména) → tady je nastavíme do file browseru.
_imp = {'seen': set()}
def _is_import_op(idn):
    # H23: SpaceFileBrowser.active_operator.bl_idname je ve tvaru 'IMAGE_OT_open' (ne 'image.open') → normalizuj.
    idn = idn.lower().replace('_ot_', '.')
    # H24: Preferences ▸ Add-ons/Extensions ▸ Install from Disk (extensions.package_install_files, preferences.addon_install,
    # theme/studiolight/app_template_install) je taky čtecí file browser → stejná lišta „Vybrat soubory z počítače“.
    # H42 (Lukáš 9.11.): seznam povolených operátorů pořád něco vynechal (Add ▸ Image ▸ Reference, ikonka složky u cesty
    # v poli = buttons.file_browse, sequencer strip_add, node.add_file…). Obráceně: KAŽDÝ souborový prohlížeč je "čtecí"
    # (ukáže lištu „Vybrat soubory ze zařízení“), KROMĚ těch, co ukládají. Zbytečná lišta nevadí, chybějící zablokuje uživatele.
    # H42a (17. 11., h42_win.sh): wm.recover_auto_save ČTE soubor (název obsahuje 'save'), sound.mixdown ZAPISUJE zvuk.
    if 'recover' in idn: return True
    if any(w in idn for w in ('export', 'save', 'render.', 'bake', 'write', 'screenshot', 'directory_browse', 'mixdown')):
        return False
    return True
_u3 = {'close': None}
def _u3_cleanup():
    # po file.execute zůstal Blenderův prohlížeč otevřený → zavřít (cancel), když tentýž areál po chvíli pořád existuje
    c = _u3['close']
    if not c: return
    for win in bpy.context.window_manager.windows:
        for a in win.screen.areas:
            if a.type == 'FILE_BROWSER' and a.as_pointer() == c[0]:
                _u3['close'] = (c[0], c[1] - 1)
                if c[1] <= 4:
                    try:
                        with bpy.context.temp_override(window=win, area=a, region=[r for r in a.regions if r.type == 'WINDOW'][0]):
                            try: bpy.ops.file.cancel()
                            except Exception: bpy.ops.screen.back_to_previous()
                        print('U3_CLOSED', flush=True)
                    except Exception as e: print('U3_CLOSE failed', e, flush=True)
                    _u3['close'] = None
                return
    _u3['close'] = None
_DIRECT_OK = ('image.open', 'object.empty_image_add', 'node.add_file', 'wm.obj_import', 'wm.stl_import', 'wm.ply_import', 'wm.usd_import',
              'wm.alembic_import', 'wm.collada_import', 'import_scene.fbx', 'import_scene.gltf', 'import_scene.obj', 'import_curve.svg', 'import_anim.bvh', 'import_scene.x3d')
def _direct_ok(idn): return idn.lower().replace('_ot_', '.') in _DIRECT_OK
def _import_assist():
    try:
        _u3_cleanup()
        cur = set()
        pick = None
        if _os.path.exists('/tmp/web_pick.txt'):
            pick = open('/tmp/web_pick.txt').read().split('\\n'); _os.remove('/tmp/web_pick.txt')
        for win in bpy.context.window_manager.windows:
            for a in win.screen.areas:
                if a.type != 'FILE_BROWSER': continue
                for sp in a.spaces:
                    if sp.type != 'FILE_BROWSER' or sp.active_operator is None or not _is_import_op(sp.active_operator.bl_idname): continue
                    key = sp.as_pointer(); cur.add(key)
                    if key not in _imp['seen']:
                        _imp['seen'].add(key); print('WEB_FILE_IMPORT ' + sp.active_operator.bl_idname.lower().replace('_ot_', '.'), flush=True)
                    if pick and len(pick) > 1:
                        sp.params.directory = pick[0].encode(); sp.params.filename = pick[1]
                        print('WEB_FILE_IMPORT_PICKED ' + pick[0] + ' ' + str(len(pick) - 1), flush=True)
                        if len(pick) > 2 and pick[2] and _direct_ok(sp.active_operator.bl_idname):
                            # U3: rovnou spustit (jako tlačítko Import), uživatel nemusí v Blenderově prohlížeči klikat znovu
                            try:
                                reg = [r for r in a.regions if r.type == 'WINDOW'][0]
                                with bpy.context.temp_override(window=win, area=a, region=reg, space_data=sp):
                                    names = pick[2].split('	')
                                    if len(names) > 1 and sp.active_operator.bl_idname.lower().replace('_ot_', '.') == 'image.open':
                                        op = sp.active_operator
                                        for n in names: bpy.data.images.load(pick[0] + n, check_existing=True)
                                        print('U3_DIRECT images ' + str(len(names)), flush=True)
                                        bpy.ops.file.cancel(); _u3['close'] = (a.as_pointer(), 6)
                                    else:
                                        r = bpy.ops.file.execute(); print('U3_DIRECT ' + str(r), flush=True); _u3['close'] = (a.as_pointer(), 6)
                            except Exception as e: print('U3_DIRECT failed', e, flush=True)
        if _imp['seen'] - cur:
            _imp['seen'] &= cur
            if not cur: print('WEB_FILE_IMPORT_END', flush=True)
    except Exception as e: print('IMPORT_ASSIST ERR', e)
    return 0.4
bpy.app.timers.register(_import_assist, first_interval=2.0, persistent=True)
# H20: export watcher — WASMFS obchází JS FS, proto Python hlídá adresáře a hlásí nové/změněné soubory (WEB_EXPORT <cesta>).
_ew = {'snap': None, 'pend': {}, 'render_t': 0.0}
import time as _time
@bpy.app.handlers.persistent
def _ew_render_evt(*a): _ew['render_t'] = _time.time()
for _h in (bpy.app.handlers.render_init, bpy.app.handlers.render_post, bpy.app.handlers.render_complete, bpy.app.handlers.render_cancel): _h.append(_ew_render_evt)
_EW_VIDEO = ('.mp4', '.avi', '.mkv', '.mov')
_EW_EXT = ('.obj', '.mtl', '.fbx', '.glb', '.gltf', '.bin', '.stl', '.ply', '.usd', '.usda', '.usdc', '.usdz', '.abc', '.dae', '.svg', '.x3d', '.wrl', '.png', '.jpg', '.jpeg', '.exr', '.tif', '.tiff', '.bmp', '.tga', '.hdr', '.webp', '.dds', '.mp4', '.avi', '.mkv', '.mov', '.wav', '.mp3', '.flac', '.ogg', '.pdf', '.json', '.csv', '.zip', '.vdb', '.bvh', '.blend')
def _ew_scan():
    out = {}
    for root, depth in (('/uploads', 3), ('/tmp', 1), ('/opfs/home', 2), ('/home', 2), (_os.getcwd(), 1)):
        stack = [(root, 0)]
        while stack:
            d, k = stack.pop()
            try: it = list(_os.scandir(d))
            except Exception: continue
            for e in it:
                try:
                    if e.is_dir(follow_symlinks=False):
                        if k + 1 < depth and e.name not in ('.config', '__pycache__', '.cache'): stack.append((e.path, k + 1))
                    elif e.name.lower().endswith(_EW_EXT) and 'autosave' not in e.name and not e.name.endswith(('.blend1', '.blend@')) and e.name != 'quit.blend' and not e.name.startswith('copybuffer'):
                        st = e.stat(); out[e.path] = (st.st_mtime_ns, st.st_size)
                except Exception: pass
    return out
def _export_watch():
    try:
        cur = _ew_scan()
        if _ew['snap'] is None: _ew['snap'] = cur; return 0.5
        rendering = _time.time() - _ew['render_t'] < 5.0   # V2: video se zapisuje po snímcích → nenabízet rozepsaný soubor
        for p, v in cur.items():
            if _ew['snap'].get(p) == v: continue
            if rendering and p.lower().endswith(_EW_VIDEO): _ew['pend'].pop(p, None); continue
            if _ew['pend'].get(p) == v:
                _ew['snap'][p] = v; del _ew['pend'][p]
                if v[1] > 0: print('WEB_EXPORT ' + p, flush=True)
            else: _ew['pend'][p] = v
        for p in list(_ew['snap']):
            if p not in cur: del _ew['snap'][p]
    except Exception as e: print('EXPORT_WATCH ERR', e)
    return 0.5
bpy.app.timers.register(_export_watch, first_interval=3.0, persistent=True)
def _save_prefs():
    try:
        if bpy.context.preferences.is_dirty: bpy.ops.wm.save_userpref(); print('USERPREF saved')
    except Exception as e: print('USERPREF save ERR', e)
    return 5.0
bpy.app.timers.register(_save_prefs, first_interval=10.0, persistent=True)
# Help ▸ Manual, odkazy v dialozích: webbrowser.open() na webu nic nedělá → pošli URL stránce (main.js scan → window.open).
import webbrowser as _wb, sys as _sys
class _WebBrowser(_wb.BaseBrowser):
    def open(self, url, new=0, autoraise=True):
        print('WEB_OPEN_URL ' + url); _sys.stdout.flush(); return True
_wb.register('blender-web', None, _WebBrowser('blender-web'), preferred=True)
_cap_pool()
bpy.app.handlers.load_post.append(_on_new)
# B3k: lite platí i po File ▸ New / otevření souboru (persistent). Původní hodnoty si pamatuje a do .blend je při ukládání
# vrátí (save_pre), po uložení zase lite (save_post), takže soubor z iPadu má na PC svoje stíny / vzorky.
_ml_orig = {}
def _ml_items(sc):
    return ((sc.render, 'render', 'preview_pixel_size', '${D}'), (sc.eevee, 'eevee', 'taa_samples', 1), (sc.eevee, 'eevee', 'use_shadows', False),
            (sc.eevee, 'eevee', 'use_raytracing', False), (sc.eevee, 'eevee', 'use_volumetric_shadows', False), (sc.eevee, 'eevee', 'use_gtao', False))
def _mp_lite_eevee(*a):
    if '${E}' != '1': return
    ok = []
    for sc in bpy.data.scenes:
        for obj, grp, name, val in _ml_items(sc):
            try:
                if hasattr(obj, name):
                    k = (sc.name, grp, name)
                    if k not in _ml_orig: _ml_orig[k] = getattr(obj, name)
                    setattr(obj, name, val); ok.append(name)
            except Exception as e: print('MPLITE_EEVEE', name, e)
    print('MPLITE_EEVEE applied ' + ','.join(sorted(set(ok))), flush=True)
def _ml_load(*a):
    _ml_orig.clear(); _mp_lite_eevee()
def _ml_save_pre(*a):
    for sc in bpy.data.scenes:
        for obj, grp, name, val in _ml_items(sc):
            k = (sc.name, grp, name)
            try:
                if k in _ml_orig and getattr(obj, name) == val: setattr(obj, name, _ml_orig[k])
            except Exception as e: print('MPLITE_EEVEE save', name, e)
_mp_lite_eevee()
if '${E}' == '1':
    bpy.app.handlers.load_post.append(bpy.app.handlers.persistent(_ml_load))
    bpy.app.handlers.save_pre.append(bpy.app.handlers.persistent(_ml_save_pre))
    bpy.app.handlers.save_post.append(bpy.app.handlers.persistent(_mp_lite_eevee))
# Autosave: Blenderův vlastní autosave timer na webu nezapíše nic (ověřeno 3 min, 1 min interval) a /tmp je v paměti.
# iPad Safari zabíjí tab na pozadí → vlastní kopie do /opfs/home/_autosave.blend (viditelná v 📁), jen když je scéna změněná.
import os, time
_AS = '/opfs/home/_autosave.blend'
_AS_EVERY = float('${t}')
_as = {'wait': _AS_EVERY}
try:
    if os.path.exists(_AS): os.replace(_AS, '/opfs/home/_autosave_prev.blend'); print('AUTOSAVE previous session kept as /opfs/home/_autosave_prev.blend')
except Exception as e: print('AUTOSAVE rotate ERR', e)
_PREV = '/opfs/home/_autosave_prev.blend'
_RESTORE = '${r}'
_offer = {'tries': 0}
def _offer_restore():
    # Po pádu/zavření tabu nabídnout poslední autosave (popup v Blenderu, funguje i prstem).
    _offer['tries'] += 1
    try:
        wm = bpy.context.window_manager
        if not wm.windows:
            return 2.0 if _offer['tries'] < 30 else None
        if bpy.data.filepath or not os.path.exists(_PREV) or os.path.getsize(_PREV) < 1000: return None
        if _RESTORE == 'no': return None
        if _RESTORE == 'crashed': print('RESTORE_CRASHED_OFFER', os.path.getsize(_PREV), flush=True); return None
        if _RESTORE == 'auto':
            mt = int(os.path.getmtime(_PREV)); print('RESTORE_AUTO', os.path.getsize(_PREV), flush=True)
            bpy.ops.wm.open_mainfile(filepath=_PREV)
            print('WEB_RESTORED', mt, flush=True); return None
        def _draw(self, ctx):
            op = self.layout.operator('wm.open_mainfile', text='Obnovit poslední práci', icon='FILE_REFRESH')
            op.filepath = _PREV
            self.layout.label(text='Soubor: _autosave_prev.blend (též v 📁)')
        print('RESTORE_OFFER', os.path.getsize(_PREV), flush=True)
        wm.popup_menu(_draw, title='Našel jsem rozdělanou práci', icon='INFO')
    except Exception as e: print('RESTORE_OFFER ERR', e)
    return None
def _file_menu_restore(self, ctx):
    if os.path.exists(_PREV) and os.path.getsize(_PREV) > 1000:
        self.layout.separator()
        self.layout.operator('wm.open_mainfile', text='Obnovit poslední práci (autosave)', icon='FILE_REFRESH').filepath = _PREV
try: bpy.types.TOPBAR_MT_file.append(_file_menu_restore)
except Exception as e: print('RESTORE menu ERR', e)
bpy.app.timers.register(_offer_restore, first_interval=5.0, persistent=True)
def _autosave():
    try:
        if bpy.data.is_dirty and bpy.context.window_manager.windows:
            t = time.time()
            bpy.ops.wm.save_as_mainfile(filepath=_AS, copy=True, compress=True)
            dt = time.time() - t
            _as['wait'] = max(_AS_EVERY, dt * 20); _as['last'] = time.time()
            print('AUTOSAVE', os.path.getsize(_AS), round(dt, 2))
    except Exception as e: print('AUTOSAVE ERR', e)
    return _as['wait']
bpy.app.timers.register(_autosave, first_interval=_AS_EVERY, persistent=True)
# B3-POJISTKA: iPad padá typicky 0,2–2 s po přepnutí na Material Preview / jiný workspace (tvorba shaderů). msgbus zavolá
# uložení hned po přepnutí, ještě před vykreslením, takže se neztratí práce od posledního 30s autosave.
_as['last'] = 0.0
def _autosave_now(reason):
    try:
        if bpy.data.is_dirty and time.time() - _as['last'] > 3.0:
            t = time.time()
            bpy.ops.wm.save_as_mainfile(filepath=_AS, copy=True, compress=True)
            _as['last'] = time.time()
            print('AUTOSAVE', reason, os.path.getsize(_AS), round(_as['last'] - t, 2), flush=True)
    except Exception as e: print('AUTOSAVE ERR', reason, e)
_as_owner = object()
def _as_subscribe(*_):
    bpy.msgbus.clear_by_owner(_as_owner)
    bpy.msgbus.subscribe_rna(key=(bpy.types.View3DShading, 'type'), owner=_as_owner, args=('shading',), notify=_autosave_now)
    bpy.msgbus.subscribe_rna(key=(bpy.types.Window, 'workspace'), owner=_as_owner, args=('workspace',), notify=_autosave_now)
# H52: kontrola UI fontu po startu (BLF měří text na CPU; nulová šířka = font se nenačetl → JS ukáže lištu).
def _font_probe():
    try:
        import blf
        w = blf.dimensions(0, 'Hello World')[0]
        print('WEB_FONT', 'OK' if w > 10 else 'BAD', round(w, 1), flush=True)
    except Exception as e: print('WEB_FONT ERR', e, flush=True)
    return None
bpy.app.timers.register(_font_probe, first_interval=12.0, persistent=True)
# M2: JS (ukazatel RAM, červená) napíše /tmp/autosave_req.txt → uložit hned.
def _autosave_req():
    try:
        # H53: červený ukazatel RAM zastaví přehrávání (soft body/cloth/částice cache roste ~24 B/vrchol/snímek)
        if os.path.exists('/tmp/mem_red.txt'):
            os.remove('/tmp/mem_red.txt')
            for w in bpy.context.window_manager.windows:
                if w.screen.is_animation_playing:
                    with bpy.context.temp_override(window=w, screen=w.screen): bpy.ops.screen.animation_cancel(restore_frame=False)
                    print('WEB_MEM_STOP playback stopped (RAM red)', flush=True)
        # žádost zůstává, dokud není co uložit (scéna nezměněná = nic nehrozí ztratit)
        if os.path.exists('/tmp/autosave_req.txt') and bpy.data.is_dirty and bpy.context.window_manager.windows:
            os.remove('/tmp/autosave_req.txt')
            _as['last'] = 0.0
            _autosave_now('mem-red')
    except Exception as e: print('AUTOSAVE REQ ERR', e)
    return 2.0
bpy.app.timers.register(_autosave_req, first_interval=5.0, persistent=True)
# O1d: JS našel novou verzi a uživatel 2 s nic nedělá → když neběží modal operátor / render / přehrávání: uložit (je-li co) a říct JS.
def _upd_tick():
    try:
        if not os.path.exists('/tmp/upd_req.txt'): return 1.0
        wm = bpy.context.window_manager
        busy = (bpy.app.is_job_running('RENDER') or bpy.app.is_job_running('OBJECT_BAKE') or
                any(len(w.modal_operators) for w in wm.windows) or any(w.screen.is_animation_playing for w in wm.windows))
        if busy: return 1.0
        os.remove('/tmp/upd_req.txt')
        st = 'clean'
        if bpy.data.is_dirty:
            bpy.ops.wm.save_as_mainfile(filepath=_AS, copy=True, compress=True); _as['last'] = time.time(); st = 'saved'
            print('AUTOSAVE update', os.path.getsize(_AS), flush=True)
        with open('/tmp/upd_state.txt', 'w') as f: f.write(st)
        print('O1D state', st, flush=True)
    except Exception as e: print('O1D ERR', e, flush=True)
    return 1.0
bpy.app.timers.register(_upd_tick, first_interval=5.0, persistent=True)
_as_subscribe()
bpy.app.handlers.load_post.append(bpy.app.handlers.persistent(_as_subscribe))`,L=navigator.maxTouchPoints>1&&/Macintosh|iPad/.test(navigator.userAgent),U=p.get("webkit_sim")==="1"||/AppleWebKit/.test(navigator.userAgent)&&!/Chrome|Chromium|CriOS|Edg|Firefox|FxiOS/.test(navigator.userAgent),K=parseInt(p.get("pool")||(L||p.get("ipad")==="1"?"8":"32"),10)||32,ae=`import bpy, os
_dirty = [None]
try:
    # C1: uložené uživatelské nastavení z doby před Cycles nemá add-on zapnutý
    if bpy.app.build_options.cycles and 'cycles' not in bpy.context.preferences.addons:
        import addon_utils; addon_utils.enable('cycles', default_set=True)
except Exception: pass
def _drop_one(fp):
    # H38: soubor přetažený na plátno (main.js): import jako FileHandlery desktopu, obrázky načíst
    ext = os.path.splitext(fp)[1].lower()
    imp = {'.obj': 'wm.obj_import', '.stl': 'wm.stl_import', '.ply': 'wm.ply_import', '.fbx': 'import_scene.fbx',
           '.glb': 'import_scene.gltf', '.gltf': 'import_scene.gltf', '.usd': 'wm.usd_import', '.usda': 'wm.usd_import',
           '.usdc': 'wm.usd_import', '.usdz': 'wm.usd_import', '.abc': 'wm.alembic_import', '.svg': 'import_curve.svg', '.bvh': 'import_anim.bvh'}
    try:
        if ext in imp:
            mod, op = imp[ext].split('.'); r = getattr(getattr(bpy.ops, mod), op)(filepath=fp)
        elif ext in ('.png', '.jpg', '.jpeg', '.exr', '.hdr', '.tif', '.tiff', '.bmp', '.tga', '.webp'):
            r = bpy.data.images.load(fp, check_existing=True).name
        else:
            r = 'jen nahráno do /uploads'
        print('DROP_REQ', fp, r)
    except Exception as e: print('DROP_REQ failed', fp, e)
_packed_try = set()
def _pack_uploads():
    # H54: obrázek ze zařízení leží v /uploads (MEMFS, po reloadu/obnově autosave pryč) → zabalit do .blend, jinak je růžový
    for im in bpy.data.images:
        if im.source != 'FILE' or im.packed_file is not None or not im.filepath or im.library: continue
        k = (im.name, im.filepath)
        if k in _packed_try: continue
        try: ap = bpy.path.abspath(im.filepath)
        except Exception: continue
        if not ap.startswith('/uploads/') or not os.path.isfile(ap): continue
        _packed_try.add(k)
        try: im.pack(); print('H54 packed', im.name)
        except Exception as e: print('H54 pack failed', im.name, e)
def _open_tick():
    try:
        _pack_uploads()
        d = '1' if bpy.data.is_dirty else '0'
        if d != _dirty[0]:
            _dirty[0] = d
            with open('/tmp/dirty.txt', 'w') as f: f.write(d)
        p = '/tmp/open_req.txt'
        if os.path.exists(p):
            with open(p) as f: fp = f.read().strip()
            os.remove(p)
            print('OPEN_REQ', fp)
            bpy.ops.wm.open_mainfile(filepath=fp)
        p = '/tmp/drop_req.txt'
        if os.path.exists(p):
            with open(p) as f: fps = [x for x in f.read().split('\\n') if x]
            os.remove(p)
            for fp in fps: _drop_one(fp)
    except Exception as e: print('OPEN_REQ failed', str(e).replace('\\n', ' '))
    return 0.3
bpy.app.timers.register(_open_tick, first_interval=1.0, persistent=True)
# 4. 12.: Safari/iPad Ctrl+S = stažení přes /tmp/websave (MEMFS) → po reloadu v Open Recent mrtvé položky; /mnt složky (Chrome) se po reloadu
# musí vybrat znovu. Při startu odstranit neexistující (= desktop File ▸ Open Recent ▸ Clear Recent Files List ▸ Items Not Found).
def _prune_recent():
    try: bpy.ops.wm.clear_recent_files(remove='MISSING')
    except Exception as e: print('RECENT prune failed', e)
    return None
bpy.app.timers.register(_prune_recent, first_interval=1.5)
# P0: CJK font se načítá líně (main.js loadCjkFont). Jazyk zh/ja/ko → požádat JS, po /tmp/cjk_ready.txt znovu načíst fonty UI.
_CJK_FONT = os.path.join(bpy.utils.system_resource('DATAFILES'), 'fonts', 'Noto Sans CJK Regular.woff2')
_cjk = {'asked': False, 'done': os.path.exists(_CJK_FONT), 'ready': False, 'tries': 0}
def _cjk_w():
    import blf
    blf.size(0, 20.0); return blf.dimensions(0, '日本語')[0]
def _cjk_tick():
    try:
        if _cjk['done']: return None
        lang = bpy.context.preferences.view.language
        if lang[:2] in ('zh', 'ja', 'ko') and not _cjk['asked']:
            _cjk['asked'] = True; print('WEB_CJK_NEED', lang, flush=True)
        if os.path.exists('/tmp/cjk_ready.txt'):
            os.remove('/tmp/cjk_ready.txt'); _cjk['ready'] = True; _cjk['w0'] = _cjk_w()
        if _cjk['ready']:
            v = bpy.context.preferences.view
            v.font_path_ui = v.font_path_ui  # update = BLF_cache_clear + reinit_font → BLF_load_font_stack najde nový soubor
            _cjk['tries'] += 1
            # H62: the reload sometimes doesn't pick the new font up (width = tofu) → retry next tick (max 10×)
            if _cjk_w() != _cjk['w0'] or _cjk['tries'] >= 10:
                _cjk['done'] = True; print('WEB_CJK_LOADED', os.path.exists(_CJK_FONT), 'tries', _cjk['tries'], flush=True)
            else:
                # the font face came up without glyphs (its own width = tofu too): unload so the next reinit reopens it
                import blf; blf.unload(_CJK_FONT); print('WEB_CJK_RETRY', _cjk['tries'], flush=True)
    except Exception as e: print('WEB_CJK ERR', e, flush=True)
    return 1.0
bpy.app.timers.register(_cjk_tick, first_interval=2.0, persistent=True)
# P0: iPad (lean) build je bez Mantaflow → srozumitelná hláška místo „Built without Fluid modifier“ / tichého nic.
if not bpy.app.build_options.fluid:
    _FLUID_MSG = 'Simulace kapalin je jen v plné verzi (experimentální)'
    def _fluid_draw(self, ctx):
        col = self.layout.column(align=True)
        col.label(text=_FLUID_MSG, icon='INFO')
        col.label(text='Zapni ji na úvodní obrazovce: „Plná verze (experimentální)“')
    try: bpy.types.PHYSICS_PT_fluid.draw = _fluid_draw
    except Exception as e: print('FLUID msg ERR', e)
    try:
        import bl_operators.object_quick_effects as _qe
        def _fluid_cancel(self, ctx):
            self.report({'ERROR'}, _FLUID_MSG); return {'CANCELLED'}
        _qe.QuickSmoke.execute = _fluid_cancel; _qe.QuickLiquid.execute = _fluid_cancel
    except Exception as e: print('FLUID quick ERR', e)`,te=`import bpy
_WEB_LINKS = (
    ("About Blender Web (unofficial)", "https://github.com/GGlukyy/blender-wasm#readme"),
    ("GitHub: GGlukyy/blender-wasm", "https://github.com/GGlukyy/blender-wasm"),
    ("itch.io: ggluki", "https://ggluki.itch.io/blender-web-unofficial-test"),
    ("Source code (GPL): GGlukyy/blender", "https://github.com/GGlukyy/blender"),
    ("Based on HeyPuter/blender-wasm", "https://github.com/heyputer/blender-wasm"),
)
def _web_status(self, context):
    self.layout.operator("wm.url_open", text="Unofficial web port · GGluki", emboss=False).url = _WEB_LINKS[1][1]
def _web_help(self, context):
    self.layout.separator()
    for t, u in _WEB_LINKS:
        self.layout.operator("wm.url_open", text=t, icon='URL').url = u
bpy.types.STATUSBAR_HT_header.append(_web_status)
bpy.types.TOPBAR_MT_help.append(_web_help)`,me=p.has("threads")?parseInt(p.get("threads"),10)||0:L||p.get("ipad")==="1"?4:0,ye=Zn(p);window.Module={poolSize:K,arguments:["--factory-startup",...me>0?["-t",String(me)]:[],"--python-expr",x,"--python-expr",ae,"--python-expr",te,...ko(),...ao(ye),...window.__BARGS||[]],canvas:$,print:f=>{F(f),zt(f)},printErr:f=>{F("[err] "+f),zt(f)},instantiateWasm:(f,m)=>(WebAssembly.instantiate(Te,f).then(M=>{Te=null,m(M.instance,M.module)}),{}),preRun:[function(){try{if(Tn||(ENV.BLENDER_WEB_OPFS="1"),ENV.HOME=Tn?"/tmp":"/opfs/home",ENV.BLENDER_SYSTEM_RESOURCES="/assets/5.3",ENV.BLENDER_SYSTEM_PYTHON="/assets",ENV.PYTHONHOME="/assets",ENV.WGSL_SEED_URL=new URL("wgsl-cache.json",location.href).href,window.__CAPENV)for(const f in window.__CAPENV)ENV[f]=window.__CAPENV[f];ENV.WGPU_PERF="1",me>0&&(ENV.OPENIMAGEIO_THREADS=String(me));{const f=new URLSearchParams(location.search);f.get("bgpurge")==="0"&&(ENV.WGPU_BG_PURGE="0");const m=f.get("bp");(m==="1"||m!=="0"&&(f.get("ipad")==="1"||L))&&(ENV.WGPU_BP="1");const M=f.get("probe1k");(M==="1"||M!=="0"&&(f.get("ipad")==="1"||L))&&(ENV.BLENDER_WEB_PROBE_1K="1")}ENV.WGPU_BP,new URLSearchParams(location.search).get("perf")==="1"&&new URLSearchParams(location.search).get("reglog")==="1"&&(ENV.WGPU_REGIONLOG="1"),new URLSearchParams(location.search).get("passlog")==="1"&&(ENV.WGPU_PASSLOG="1"),new URLSearchParams(location.search).get("nocompute")==="1"&&(ENV.WGPU_NO_COMPUTE="1");{const f=new URLSearchParams(location.search).get("nodualsrc");(f==="1"||f!=="0"&&(L||U||window.__noDualSrc))&&(ENV.WGPU_NO_DUALSRC="1")}console.log("WEB_FLAGS "+JSON.stringify({nodualsrc:ENV.WGPU_NO_DUALSRC||"0",mp_lite:E,pool:K,bp:ENV.WGPU_BP||"0",webkit:U,ipad_ua:L})),new URLSearchParams(location.search).get("compilelog")==="1"&&(ENV.WGPU_LOG_COMPILE="1"),new URLSearchParams(location.search).get("drawlog")==="1"&&(ENV.WGPU_LOG_DRAWS="1"),new URLSearchParams(location.search).get("iconprev")==="1"&&(ENV.BLENDER_WEB_ICON_PREVIEWS="1");{const f=new URLSearchParams(location.search).get("env");if(f)for(const m of f.split(",")){const[M,k]=m.split("=");/^[A-Z0-9_]+$/.test(M)&&(ENV[M]=k??"1")}}}catch(f){F("preRun ENV: "+f)}Module.geckoProviders={0:oa},ENV.BLENDER_WEB_ASSET_PROVIDER="1"}],onRuntimeInitialized:()=>{Po(),ro(ye,$,F),window.__rtInit=!0;try{window.Module.FS.mkdir(xt)}catch{}try{window.Module.ccall("blender_web_set_has_fsaccess",null,["number"],[Nt?1:0])}catch(f){F("set_has_fsaccess: "+f)}},onAbort:f=>{let m="";try{m=String(new Error().stack).slice(0,1500)}catch{}const M=String(f),k=M.indexOf(" @@STACK@@ ");M.slice(0,k<0?200:Math.min(k,200)),k<0||M.slice(k+11,k+4011),F("ABORT: "+f),mn("Failed to start: "+f)}};const Se=(f,m,M)=>{if(document.getElementById("oom-overlay"))return;const k=document.createElement("div");if(k.id="oom-overlay",k.style.cssText="position:fixed;inset:0;z-index:99999;background:#b00020;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:32px;font:600 28px/1.4 -apple-system,sans-serif",k.innerHTML="<div style='font-size:64px'>⚠️</div><div>"+f+"</div><div style='font-weight:400;font-size:22px;margin-top:16px;max-width:640px'>"+m+"</div>",M){const S=document.createElement("button");S.textContent=M.label,S.style.cssText="margin-top:24px;font-size:22px;padding:10px 22px",S.onclick=M.onclick,k.appendChild(S)}document.body.appendChild(k)},O=/out of memory|Cannot allocate Wasm memory/i,he=()=>{mn("Out of memory — close this tab completely and reopen the page. / Nedostatek paměti — zavři tento tab a otevři stránku znovu."),Se("Safari didn't give Blender memory / Safari nedalo Blenderu paměť","<b>Close this tab completely</b> (swipe it away in the tab overview) and open the page again — Safari frees the memory of a crashed tab late. Close other heavy tabs too. Private tabs have a lower limit.<br><br><b>Zavři tuhle záložku úplně</b> (v přehledu záložek ji odsuň pryč) a otevři stránku znovu — Safari uvolňuje paměť spadlé záložky se zpožděním. Zavři i ostatní těžké záložky. V soukromém tabu je limit nižší.",{label:"Try with less memory / Zkusit s menší pamětí",onclick:()=>{const f=new URL(location.href);f.searchParams.set("pool","4"),location.href=f.toString()}})};addEventListener("unhandledrejection",f=>{O.test(String(f.reason&&(f.reason.message||f.reason)))&&he()}),addEventListener("error",f=>{O.test(String(f.message||f.error&&f.error.message||""))&&he()});try{const f=indexedDB.open("blender-probe");f.onerror=()=>Se("Soukromý tab není podporován","Otevři Blender v normálním tabu Safari (ne v soukromém)."),f.onsuccess=()=>{try{f.result.close()}catch{}}}catch{Se("Soukromý tab není podporován","Otevři Blender v normálním tabu Safari (ne v soukromém).")}const fe=function(){const f=globalThis.__PT_SEARCH||location.search,m=/[?&]webkit_sim=1/.test(f),M=m&&/[?&]sim_nos1=1/.test(f);if(m&&globalThis.GPUAdapter&&!GPUAdapter.prototype.__sim){const w=GPUAdapter.prototype;w.__sim=!0;const v=new Set(["atomic-vec2u-min-max","clip-distances","dual-source-blending","primitive-index","subgroup-size-control","subgroups","texture-component-swizzle","texture-compression-unaligned","texture-formats-tier2"]),R={maxBufferSize:1073741824,maxStorageBufferBindingSize:1073741824,maxColorAttachmentBytesPerSample:64,maxSampledTexturesPerShaderStage:44};M&&(R.maxStorageBuffersPerShaderStage=8);const C=(/[?&]sim_keep=([^&]*)/.exec(f)||[])[1],z=(/[?&]sim_nocap=([^&]*)/.exec(f)||[])[1];if(C)for(const H of C.split(","))v.delete(H);if(z)for(const H of z.split(","))delete R[H];const N=Object.getOwnPropertyDescriptor(w,"features"),J=Object.getOwnPropertyDescriptor(w,"limits");Object.defineProperty(w,"features",{get(){return new Set([...N.get.call(this)].filter(H=>!v.has(H)&&!H.startsWith("chromium-")))}}),Object.defineProperty(w,"limits",{get(){const H=J.get.call(this),q={};for(const B in H)q[B]=B in R?Math.min(H[B],R[B]):H[B];return q}}),console.log("WEBKIT_SIM on")}if(globalThis.GPUAdapter&&!GPUAdapter.prototype.__s1){const w=GPUAdapter.prototype,v=w.requestDevice;w.__s1=!0,w.requestDevice=function(R){R=Object.assign({},R||{});const C=Object.assign({},R.requiredLimits||{});for(const z of["maxStorageBuffersInFragmentStage","maxStorageBuffersInVertexStage","maxStorageTexturesInFragmentStage","maxStorageTexturesInVertexStage"])z in this.limits&&!(z in C)&&(C[z]=M?8:this.limits[z]);return R.requiredLimits=C,v.call(this,R)}}if(!globalThis.GPUDevice)return;const k=GPUDevice.prototype,S=new WeakMap,Pe=new Map,W=globalThis.__OVR_STATS={specialized:0,leftover:0,modules:0,ovModules:0,pipes:0},at=()=>{(W.specialized<=3||W.specialized%100===0)&&console.log("OVR_SPEC "+JSON.stringify(W))},Re=k.createShaderModule;k.createShaderModule=function(w){const v=Re.call(this,w);if(W.modules++,w&&typeof w.code=="string"&&/\boverride\b/.test(w.code)&&(S.set(v,w),W.ovModules++),w&&typeof w.code=="string")for(const R of w.code.matchAll(/(\w+)\s*:\s*texture_storage_\w+<(\w+),\s*read_write>/g))/^r32(float|uint|sint)$/.test(R[2])||console.log("WGPU_RW_STORAGE_BAD '"+(w.label||"?")+"' var="+R[1]+" fmt="+R[2]);return v};const Et=(w,v)=>w==="bool"?v?"true":"false":w==="u32"?String(v>>>0):w==="i32"?String(v|0):Number.isInteger(v)?v.toFixed(1):String(v),Oe=(w,v)=>{if(!v)return;const R=S.get(v.module);if(!R)return;const C=v.constants||{},z=R.code+"\0"+JSON.stringify(C);let N=Pe.get(z);if(!N){const J=R.code.replace(/(?:@id\((\d+)\)\s*)?override\s+(\w+)\s*:\s*(\w+)\s*(?:=\s*([^;]+))?;/g,(H,q,B,X,xe)=>{let Q=C[B];return Q===void 0&&q!==void 0&&(Q=C[q]),Q!==void 0?`const ${B} : ${X} = ${Et(X,Q)};`:xe!==void 0?`const ${B} : ${X} = ${xe.trim()};`:H});/\boverride\b/.test(J)&&(W.leftover++,m&&console.log("WEBKIT_SIM_BAD override zůstal: '"+(R.label||"?")+"'")),W.specialized++,N=Re.call(w,{...R,code:J}),Pe.set(z,N),at()}v.module=N,delete v.constants},je=k.createRenderPipeline,rt=k.createComputePipeline,ge=/[?&]pipethrow=(\w+)/.exec(globalThis.__PT_SEARCH||location.search);let _e=null,Fe=null;const re=w=>{console.log("WGPU_NOTE "+w);try{(Fe||(Fe=new BroadcastChannel("blender-gpuerr"))).postMessage(w)}catch{}},ve=/[?&]tel=1/.test(globalThis.__PT_SEARCH||location.search);let st=null;const Le=w=>{try{const v=(w.vertex&&w.vertex.buffers||[]).map(R=>R?R.arrayStride+":"+[...R.attributes].map(C=>C.shaderLocation+"="+C.format).join(","):"-").join("|");(st||(st=new BroadcastChannel("blender-pipe"))).postMessage({label:w.label,vb:v,n:W.pipes})}catch{}};if(ve){const w={rgba32float:16,rg32float:8,rgba16float:8,"depth32float-stencil8":8,r8unorm:1,r8uint:1,r8snorm:1,rg8unorm:2,r16float:2,r16uint:2,rg16float:4},v=new WeakMap,R={alloc:0,freed:0};let C=null;const z=()=>{try{(C||(C=new BroadcastChannel("blender-churn"))).postMessage(R)}catch{}},N=k.createTexture,J=globalThis.GPUTexture&&GPUTexture.prototype,H=J&&J.destroy;J&&(k.createTexture=function(q){const B=N.call(this,q),X=B.width*B.height*B.depthOrArrayLayers*(w[B.format]||4)*(B.mipLevelCount>1?1.33:1)/1048576;return v.set(B,X),R.alloc+=X,z(),B},J.destroy=function(){const q=v.get(this);return q&&(R.freed+=q,v.delete(this),z()),H.call(this)})}if(/[?&]memtop=1/.test(globalThis.__PT_SEARCH||location.search)&&globalThis.GPUTexture&&!k.__memtop){k.__memtop=!0;const w=a=>{if(a=String(a),/^(bc1|bc4|etc2-rgb8|etc2-rgb8a1|eac-r11)/.test(a))return .5;if(/^(bc|etc2|eac|astc)/.test(a))return 1;if(a==="depth32float-stencil8")return 8;if(a==="depth24plus-stencil8"||a==="depth24plus"||a==="depth32float")return 4;if(a==="depth16unorm")return 2;if(a==="stencil8")return 1;if(/^(rgb10a2|rg11b10|rgb9e5|bgra8|rgba8)/.test(a))return 4;const s=/^(r|rg|rgba)(8|16|32)/.exec(a);return s?s[1].length*(+s[2]/8):4},v=new Map;let R=1;const C={pipes:0,cpipes:0,bindGroups:0,bgLayouts:0,samplers:0,modules:0,wgslBytes:0},z=new FinalizationRegistry(a=>v.delete(a)),N=(a,s)=>{const c=R++;s.ref=new WeakRef(a),v.set(c,s),z.register(a,c),a.__mtid=c},J=a=>{a.__mtid&&(v.delete(a.__mtid),a.__mtid=0)},H=k.createTexture,q=k.createBuffer,B=GPUTexture.prototype.destroy,X=GPUBuffer.prototype.destroy;k.createTexture=function(a){const s=H.call(this,a);try{let c=0;const b=s.dimension==="3d";for(let T=0;T<s.mipLevelCount;T++)c+=Math.max(1,s.width>>T)*Math.max(1,s.height>>T)*(b?Math.max(1,s.depthOrArrayLayers>>T):s.depthOrArrayLayers);N(s,{k:"tex",label:s.label||a&&a.label||"",fmt:s.format,dim:s.width+"x"+s.height+"x"+s.depthOrArrayLayers+(s.mipLevelCount>1?" m"+s.mipLevelCount:"")+(s.sampleCount>1?" s"+s.sampleCount:""),bytes:c*w(s.format)*s.sampleCount,usage:s.usage})}catch{}return s},k.createBuffer=function(a){const s=q.call(this,a);try{N(s,{k:"buf",label:s.label||a&&a.label||"",fmt:"usage"+s.usage,dim:String(s.size),bytes:s.size,usage:s.usage})}catch{}return s},GPUTexture.prototype.destroy=function(){return J(this),B.call(this)},GPUBuffer.prototype.destroy=function(){return J(this),X.call(this)};for(const[a,s]of[["createBindGroup","bindGroups"],["createBindGroupLayout","bgLayouts"],["createSampler","samplers"],["createComputePipeline","cpipes"]]){const c=k[a];k[a]=function(b){return C[s]++,c.call(this,b)}}C.bgLive=0,C.viewLive=0;const xe=new FinalizationRegistry(a=>{C[a]--});{const a=k.createBindGroup;k.createBindGroup=function(s){const c=a.call(this,s);return C.bgLive++,xe.register(c,"bgLive"),c}}{const a=GPUTexture.prototype.createView;GPUTexture.prototype.createView=function(s){const c=a.call(this,s);return C.viewLive++,xe.register(c,"viewLive"),c}}const Q=k.createShaderModule;k.createShaderModule=function(a){return C.modules++,a&&typeof a.code=="string"&&(C.wgslBytes+=a.code.length),Q.call(this,a)};let Ke=0,it=null;const ct=()=>{const a=performance.now();if(!(a-Ke<3e3)){Ke=a;try{(it||(it=new BroadcastChannel("blender-memtop"))).postMessage(globalThis.__MEMTOP__(40))}catch{}}};for(const a of["createBindGroup","createBuffer","createTexture","createCommandEncoder"]){const s=k[a];k[a]=function(c){const b=s.call(this,c);return ct(),b}}const kt=GPUQueue.prototype.submit;GPUQueue.prototype.submit=function(a){const s=kt.call(this,a);return ct(),s},globalThis.__MEMTOP__=(a=20)=>{const s=[];for(const g of v.values())g.ref.deref()&&s.push(g);const c={tex:0,buf:0,ntex:0,nbuf:0},b=new Map;for(const g of s){c[g.k]+=g.bytes,c["n"+g.k]++;const I=g.k+"|"+g.label+"|"+g.fmt+"|"+g.dim,Y=b.get(I)||{k:g.k,label:g.label,fmt:g.fmt,dim:g.dim,n:0,bytes:0};Y.n++,Y.bytes+=g.bytes,b.set(I,Y)}const T=[...b.values()].sort((g,I)=>I.bytes-g.bytes).slice(0,a).map(g=>({...g,mb:+(g.bytes/1048576).toFixed(2)}));return JSON.stringify({tex_mb:+(c.tex/1048576).toFixed(1),buf_mb:+(c.buf/1048576).toFixed(1),ntex:c.ntex,nbuf:c.nbuf,pipes:W.pipes,...C,wgsl_mb:+(C.wgslBytes/1048576).toFixed(1),specCache:Pe.size,top:T})}}k.createRenderPipeline=function(w){W.pipes++;try{ve&&Le(w),Oe(this,w.vertex),Oe(this,w.fragment);const v=w.fragment&&w.fragment.targets;if(v){for(let z=0;z<v.length;z++)if(v[z]===void 0){if(ge&&ge[1]==="sparse")throw new TypeError("Type error (simulated sparse target)");v[z]=null,W.sparse=(W.sparse||0)+1,W.sparse<=10&&re("PIPE_SPARSE '"+w.label+"' slot="+z+" of "+v.length+" fmts="+v.map(N=>N?N.format:"null"))}}if(ge&&ge[1]==="all")throw new TypeError("Type error (simulated)");const R=this;R.pushErrorScope("validation");const C=je.call(this,w);return R.popErrorScope().then(z=>{z&&(W.pipeInvalid=(W.pipeInvalid||0)+1)<=10&&re("PIPE_INVALID '"+w.label+"' tgts="+(w.fragment&&w.fragment.targets?w.fragment.targets.map(N=>N?N.format+(N.blend?"+blend":""):"null"):"-")+" "+z.message.slice(0,160))},()=>{}),C}catch(v){return W.pipeThrown=(W.pipeThrown||0)+1,console.log("WGPU_PIPE_THROW '"+(w&&w.label)+"' "+v),W.pipeThrown<=10&&re("PIPE_THROW '"+(w&&w.label)+"' "+v),_e||(_e=Re.call(this,{code:"@vertex fn main() -> @builtin(position) vec4f { return vec4f(0); }"})),je.call(this,{label:"invalid_after_throw",layout:"auto",vertex:{module:_e,entryPoint:"nope"}})}},k.createComputePipeline=function(w){return Oe(this,w.compute),rt.call(this,w)}};if(!new URLSearchParams(location.search).has("overrides")){fe();const f=globalThis.Worker;globalThis.Worker=class extends f{constructor(m,M){if(M&&String(M.name).startsWith("em-pthread")&&!M.type){const k=new URL(String(m),location.href).href;m=URL.createObjectURL(new Blob(["globalThis.__PT_SEARCH="+JSON.stringify(location.search)+";("+fe+")();importScripts("+JSON.stringify(k)+");"],{type:"text/javascript"}))}super(m,M)}}}F("loading Blender…");const be=document.createElement("script");be.src=ot()+".js",document.body.appendChild(be)}ke.onclick=()=>{Xt()};De();

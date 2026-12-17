'use strict';
// Public research guide. Keep its fixed examples independent of the viewer's display settings.
const Guide = (() => {
  const t = (en, th) => i18n.language === 'th' ? th : en;
  const samples = Object.keys(window.GUIDE_CURVES || {});
  const chips = {AS72653:[410,435,460,485,510,535], AS72652:[560,585,645,705,900,940], AS72651:[610,680,730,760,810,860]};
  const demo = {nm:460, light:'W', exp:'E2', p:1};
  const tab = (v,label,primary=false) => `<button class="btn2 ${primary?'pri':''}" data-act="tab" data-v="${v}">${label} →</button>`;
  const action = (key,label) => `<button class="btn2" data-act="guide" data-key="${key}">${label} →</button>`;
  const title = (n,text) => `<h2><small>${n}</small>${text}</h2>`;
  const fmt = v => v.toLocaleString(i18n.language,{maximumFractionDigits:2});
  const lights = () => ({OFF:t('LEDs off · background, not necessarily zero','ปิดไฟบนบอร์ด · วัดสัญญาณพื้นหลัง ซึ่งอาจไม่เป็นศูนย์'), UV:t('Near-UV LED · the response may include fluorescence as well as reflection.','ไฟใกล้อัลตราไวโอเลต · อาจเห็นทั้งแสงสะท้อนและแสงที่วัสดุเปล่งออกมา'), W:t('White LED · illuminates a broad range of visible colours.','ไฟขาว · ให้แสงหลายสีในช่วงที่ตามองเห็น'), IR:t('Infrared LED · probes the near-infrared response.','ไฟอินฟราเรด · ดูการตอบสนองในช่วงอินฟราเรดใกล้'), ALL:t('White, UV and IR LEDs on together.','เปิดไฟขาว UV และ IR พร้อมกัน')});
  const exposure = () => t('E1: 16× for 140 ms · E2: 64× for 280 ms. Gain amplifies the signal; time determines how long light is collected. E2 helps with weak signals but may saturate bright channels.','E1: ขยาย 16 เท่า นาน 140 มิลลิวินาที · E2: ขยาย 64 เท่า นาน 280 มิลลิวินาที การขยายและการสะสมแสงนานขึ้นช่วยให้เห็นสัญญาณอ่อน แต่ช่องที่สว่างมากอาจเกินขีดวัดได้');
  const subtract = () => t('Subtract OFF at the same placement, channel and exposure to reduce background. The result is a signal, not a percentage of light reflected.','หักค่า OFF ของการวาง ช่อง และระดับรับแสงเดียวกันเพื่อลดสัญญาณพื้นหลัง ผลลัพธ์เป็นค่าสัญญาณ ไม่ใช่เปอร์เซ็นต์การสะท้อนแสง');
  function help(){return `<details class="g-help"><summary>? ${t('Light, exposure and graph guide','รู้จักไฟ การรับแสง และกราฟ')}</summary><p>${Object.entries(lights()).map(([k,v])=>`<b>${k}</b> · ${v}`).join('<br>')}</p><p>${exposure()}</p><p>${subtract()}</p><p>${t('P01–P10 are separate placements. Each coloured line is one placement; the dashed line is the mean. When shown, the shaded band spans one standard deviation on either side of the mean. Darker heatmap cells indicate stronger signals.','P01–P10 คือการวางใหม่แต่ละครั้ง เส้นสีแทนแต่ละครั้ง เส้นประคือค่าเฉลี่ย หากมีแถบเงา แถบนี้แสดงค่าเฉลี่ยบวกลบหนึ่งส่วนเบี่ยงเบนมาตรฐาน ยิ่งกว้างค่ายิ่งกระจาย ช่องสีเข้มในแผนภาพคือสัญญาณแรง')}</p></details>`;}
  function context(page){
    const text = {
      gallery:t('One OB code identifies one physical object. The photo identifies it; the curves come from the sensor below the tray.','รหัส OB หนึ่งรหัสแทนขยะจริงหนึ่งชิ้น ภาพใช้ระบุชิ้น ส่วนกราฟมาจากเซนเซอร์ใต้ถาด'),
      compare:t('Compare like with like: keep light, exposure and processing the same. Try glass OB0204 and plastic OB0020. A similar curve does not prove identical material.','เทียบภายใต้แสง การรับแสง และวิธีประมวลผลเดียวกัน ลองแก้ว OB0204 กับพลาสติก OB0020 กราฟคล้ายกันไม่ได้ยืนยันว่าเป็นวัสดุเดียวกัน'),
      overview:t('Question: can the spectra distinguish four materials? A Random Forest classifier was tested in five rounds, keeping each object entirely on one side of the train/test split.','คำถาม: สเปกตรัมช่วยแยกวัสดุสี่ชนิดได้ไหม? ทดสอบโมเดล Random Forest ซึ่งใช้ต้นไม้ตัดสินใจหลายต้นร่วมกัน 5 รอบ โดยไม่ให้ชิ้นเดียวกันอยู่ทั้งชุดฝึกและชุดทดสอบในรอบเดียวกัน'),
      quality:t('Saturation means the sensor hit its limit: read corrected overflow values as lower bounds. A session is one collection run. If materials were collected in separate runs, lighting may partly explain differences.','สัญญาณอิ่มตัวคือค่าแตะเพดานที่วัดได้ ค่าล้นที่ประมาณใหม่จึงเป็นเพียงขอบล่าง แต่ละ session คือรอบเก็บข้อมูล หากเก็บวัสดุต่างชนิดคนละรอบ ความต่างอาจมาจากแสงด้วย')
    }[page];
    return text ? `<aside class="g-note">${text} ${tab('methods',msg('methodNav'))}</aside>` : '';
  }
  // Calibrated signal, one row per placement. OFF is displayed as measured.
  function row(id,p,light='W',exp='E2'){
    const s=specOf(id)[p-1];
    return s[shotIdx(light,exp)].map((v,i)=>light==='OFF'?v:v-s[shotIdx('OFF',exp)][i]);
  }
  function spark(values,lo,hi,label){
    const x=i=>8+284*(WL[i]-410)/530, y=v=>78-70*(v-lo)/(hi-lo||1);
    return `<svg class="g-spark" viewBox="0 0 300 100" role="img" aria-label="${escapeAttr(label)}"><path d="M8 ${y(0)}H292 M8 8V78" stroke="#a5bbc0" fill="none"/><polyline points="${values.map((v,i)=>`${x(i)},${y(v)}`).join(' ')}" stroke="currentColor" fill="none" stroke-width="2"/>${values.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="2.5" fill="currentColor"><title>${WL[i]} nm · ${fmt(v)}</title></circle>`).join('')}<g fill="#526572" font-size="11"><text x="8" y="96">410</text><text x="292" y="96" text-anchor="end">940 nm</text></g></svg>`;
  }
  function home(post){
    S.list=samples.slice();
    post.push(()=>{
      const panel=$('#g-examples');
      const means=samples.map(id=>window.GUIDE_CURVES[id]);
        const lo=Math.min(0,...means.flat()),hi=Math.max(0,...means.flat());
        panel.querySelectorAll('.g-plot').forEach((el,i)=>{el.innerHTML=spark(means[i],lo,hi,samples[i])+`<small>460 nm · ${fmt(means[i][WL.indexOf(460)])}</small>`;});
    });
    const count=M.objects.length;
    return `<article class="guide"><section class="g-hero"><div><div class="g-tag">AS7265x / ${t('Material study','การศึกษาวัสดุ')}</div>
    <h1>${t('Can reflected light tell waste materials apart?','แสงที่สะท้อนจากขยะช่วยแยกชนิดวัสดุได้ไหม?')}</h1>
    <p>${t(`We measured ${count} objects made of glass, metal, paper and plastic. See how a bottle becomes a graph and why moving it changes the result.`,`เราวัดขยะ ${count} ชิ้น ทั้งแก้ว โลหะ กระดาษ และพลาสติก ลองดูว่าขวดหนึ่งใบกลายเป็นกราฟได้อย่างไร และทำไมวางใหม่แล้วกราฟจึงเปลี่ยน`)}</p>
    <div class="g-actions">${tab('methods',t('How we measured','ดูวิธีทดลอง'),true)}${tab('gallery',t('Explore objects','สำรวจชิ้นขยะ'))}</div></div>
    <figure><img src="img/guide/photo_dark_room.png" alt="${t('Bottle on the measurement tray','ขวดบนถาดทดลอง')}"><figcaption><b>${t('On the tray','บนถาดทดลอง')}</b>${t('The camera records the object. A sensor below measures returning light.','กล้องบันทึกภาพ ส่วนเซนเซอร์ใต้ถาดวัดแสงที่กลับมา')}</figcaption></figure></section>
    <div class="g-stats">${[[count,t('Objects','ชิ้นขยะ')],[CL.length,t('Materials','วัสดุ')],[count*10,t('Placements','ครั้งที่วาง')],[Q.n_shots,t('Measurements','ครั้งที่วัด')],[WL.length,t('Channels','ช่องวัด')],['410–940',t('Wavelength (nm)','ความยาวคลื่น (nm)')]].map(([v,k])=>`<div><b>${fmt(v)}</b>${k}</div>`).join('')}</div>
    ${title('01',t('What does the sensor add to a photo?','เซนเซอร์บอกอะไรเพิ่มจากภาพถ่าย?'))}
    <p>${t('A camera shows shape and colour through red, green and blue channels. The AS7265x measures light in 18 narrow bands at one spot, including near-infrared light we cannot see. Two objects that look alike can return different signals. Neither sensor alone guarantees a material ID.','กล้องเก็บรูปร่างและสีผ่านช่องแดง เขียว และน้ำเงิน ส่วน AS7265x วัดแสงจากบริเวณเล็ก ๆ ใน 18 ช่วงคลื่น รวมถึงอินฟราเรดใกล้ที่ตาไม่เห็น ของที่ดูสีคล้ายกันจึงอาจให้สัญญาณต่างกัน แต่ใช้เพียงอย่างใดอย่างหนึ่งก็ยังระบุวัสดุได้ไม่แน่นอน')}</p>
    ${title('02',t('Four objects under the same white light','ขยะสี่ชิ้นภายใต้แสงขาวเดียวกัน'))}
    <p>${t('Each curve is one object, not a material average. Read from 410 to 940 nm; higher points mean stronger signals. All plots share a scale. Open a photo to see the ten placements.','กราฟแต่ละเส้นแทนหนึ่งชิ้น ไม่ใช่ค่าเฉลี่ยทั้งประเภท อ่านจาก 410 ถึง 940 nm จุดสูงคือสัญญาณแรง ทุกกราฟใช้สเกลเดียวกัน กดภาพเพื่อดูการวางทั้งสิบครั้ง')}</p>
    <div class="g-examples" id="g-examples">${samples.map(id=>`<button data-act="guide" data-key="sample" data-id="${id}" style="--curve:var(--${O[id].cls})">${photo(O[id],{className:'ph',lazy:false})}<strong>${CTH[O[id].cls]} · ${id} ↗</strong><span class="g-plot">${msg('loading')}</span></button>`).join('')}</div>
    <p class="g-caption">W · E2 − OFF · ${t('mean of 10 placements · calibrated counts','เฉลี่ย 10 การวาง · หน่วยสัญญาณที่ผ่านการปรับเทียบ')}</p>
    <div class="g-actions">${tab('methods',t('Read a graph step by step','ลองอ่านกราฟทีละขั้น'),true)}${tab('overview',msg('findings'))}</div></article>`;
  }
  const choices=(key,values,current,label=String)=>`<div class="g-choices">${values.map(v=>`<button class="btn2" data-act="guide" data-key="${key}" data-v="${v}" aria-pressed="${current===v}">${label(v)}</button>`).join('')}</div>`;
  function channelInfo(){
    const w=demo.nm,chip=Object.keys(chips).find(c=>chips[c].includes(w));
    const band=w>=810?t('Near infrared · invisible','อินฟราเรดใกล้ · มองไม่เห็น'):w>=705?t('Deep red to near-infrared boundary','บริเวณรอยต่อแดงเข้มกับอินฟราเรดใกล้'):t('Visible light','แสงที่มองเห็น');
    return `<b>${w} nm · ${chip}</b> · ${band}`;
  }
  function methods(post){
    S.list=['OB0204'];
    post.push(async()=>{const host=$('#g-lab');try{await ensure([O.OB0204.cls]);if(host.isConnected)lab();}catch{host.textContent=msg('error');}});
    return `<article class="guide g-method"><div class="g-tag">AS7265x / ${msg('methodNav')}</div><h1>${t('From a bottle to 18 numbers','จากขวดหนึ่งใบสู่ตัวเลข 18 ค่า')}</h1>
    <div class="g-actions">${action('sensor',t('Sensor','เซนเซอร์'))}${action('protocol',t('Collection','การเก็บข้อมูล'))}${action('practice',t('Try a measurement','ทดลองอ่านกราฟ'))}</div>
    <section id="sensor">${title('01',t('Where does the signal come from?','สัญญาณมาจากไหน?'))}
    <div class="g-rig card"><figure><img src="img/guide/photo_bin_setup.png" alt="${t('Prototype bin and collection display','ถังต้นแบบและหน้าจอเก็บข้อมูล')}"><figcaption>${t('Prototype and collection display','ถังต้นแบบและจอเก็บข้อมูล')}</figcaption></figure>
    <div class="g-path"><b>${t('Object on tray','ขยะบนถาด')}</b><div>↑ ${t('LED light','แสงจาก LED')}　 ↓ ${t('Returning light','แสงที่กลับมา')}</div><b>LED + AS7265x</b>↓<b>Raspberry Pi · 18 ${t('values','ค่า')}</b></div>
    <figure><img class="g-board" src="img/guide/sensor_board.png" alt="AS7265x Spectral Triad"><figcaption>${t('Sensor board · illustrative image','บอร์ดเซนเซอร์ · ภาพประกอบ')}</figcaption></figure></div>
    <p>${t('Like a torch pointing up from below the tray, the LEDs illuminate a small area. Three sensor chips each measure six bands of returning light. The Raspberry Pi records all 18 values together. The webcam photo is a reference, not the source of the curve.','เหมือนส่องไฟฉายจากใต้ถาดขึ้นไปยังขยะ ชิปเซนเซอร์สามตัวรับแสงที่กลับมาตัวละหกช่วงคลื่น Raspberry Pi บันทึกทั้ง 18 ค่าพร้อมกัน ภาพจากกล้องใช้ระบุชิ้น ไม่ได้นำมาคำนวณกราฟ')}</p>
    <div class="card"><h3>${t('Select a wavelength','เลือกความยาวคลื่น')}</h3><p>${t('Each number is the centre of a band in nanometres (nm). Colours are illustrative, especially beyond visible red.','ตัวเลขคือจุดกลางของช่วงคลื่น หน่วยนาโนเมตร (nm) สีใช้ช่วยแยกช่อง โดยเฉพาะช่วงที่เกินสีแดงเป็นสีสมมติ')}</p>
    ${Object.entries(chips).map(([chip,ws])=>`<div class="g-chip"><b>${chip}</b>${choices('nm',ws,demo.nm,w=>`<i style="background:${wlColor(w)}"></i>${w}`)}</div>`).join('')}<div id="g-channel" role="status">${channelInfo()}</div></div></section>
    <section id="protocol">${title('02',t('Why place the same object ten times?','ทำไมต้องวางชิ้นเดิมสิบครั้ง?'))}
    <ol class="g-steps">${[t('Assign a unique OB code and photograph the object.','กำหนดรหัส OB ไม่ซ้ำและถ่ายภาพประจำชิ้น'),t('Place it over the sensor window. The sensor may see a label, a crease or a clear area.','วางเหนือช่องเซนเซอร์ จุดวัดอาจตรงกับฉลาก รอยพับ หรือส่วนใส'),t('Cycle through OFF → UV → W → IR → ALL. Record E1 then E2 at each setting.','วัด OFF → UV → W → IR → ALL แต่ละโหมดวัด E1 แล้ว E2'),t('Lift and reposition for P02–P10 without prescribing angles. This samples variation within one object.','ยกและวางใหม่จนครบ P01–P10 ไม่กำหนดองศา เพื่อดูความแปรปรวนในชิ้นเดียว')].map(s=>`<li>${s}</li>`).join('')}</ol>
    <div class="g-formula">10 ${t('placements','การวาง')} × 5 ${t('light modes','โหมดไฟ')} × 2 ${t('exposures','ระดับรับแสง')} = 100 ${t('measurements per object','ครั้งต่อชิ้น')}<br><b>100 × 18 = 1,800 ${t('channel values per object','ค่าสัญญาณต่อชิ้น')}</b> · ${fmt(Q.n_shots*WL.length)} ${t('in this dataset','ค่าในชุดนี้')}</div>
    <p>${exposure()}</p></section>
    <section id="practice">${title('03',t('Read a real measurement','ลองอ่านค่าจริง'))}<p>${t('Find P03 at 460 nm under white light (W), E2. Then change just one setting. Watch the number as well as the shape: all settings below use the same vertical scale.','ลองหา P03 ที่ 460 nm ภายใต้ไฟขาว W และ E2 จากนั้นเปลี่ยนทีละอย่าง ดูทั้งตัวเลขและรูปกราฟ ทุกตัวเลือกด้านล่างใช้แกนตั้งสเกลเดียวกัน')}</p><div class="card" id="g-lab">${msg('loading')}</div>
    <p>${subtract()}</p>${help()}</section><div class="g-actions">${tab('gallery',msg('explore'),true)}${tab('compare',msg('compare'))}${tab('overview',msg('findings'))}</div></article>`;
  }
  function lab(){
    const {p,light,exp,nm}=demo,id='OB0204',j=WL.indexOf(nm),values=row(id,p,light,exp),signal=specOf(id)[p-1];
    const all=specOf(id).flatMap((_,i)=>ILL.flatMap(l=>EX.flatMap(e=>row(id,i+1,l,e))));
    const lo=Math.min(0,...all),hi=Math.max(...all),target=p===3&&nm===460&&light==='W'&&exp==='E2';
    $('#g-lab').innerHTML=`<div><b>OB0204 · ${CTH.glass}</b>${choices('light',ILL,light)}<p>${lights()[light]}</p>${choices('exp',EX,exp)}${choices('p',Array.from({length:10},(_,i)=>i+1),p,pName)}<label>${t('Wavelength','ความยาวคลื่น')} <select id="g-wave">${WL.map(w=>`<option ${w===nm?'selected':''} value="${w}">${w} nm</option>`).join('')}</select></label></div>
    <div><div class="g-caption">${t('Orange dot = selected channel. Higher = stronger signal.','จุดสีส้มคือช่องที่เลือก ยิ่งสูง สัญญาณยิ่งแรง')}<br>${t('Signal','สัญญาณ')} · ${fmt(lo)} – ${fmt(hi)} counts (cal)</div>${spark(values,lo,hi,`${pName(p)} · ${light} · ${exp}`)}<div class="g-result" role="status">${target?'✓ ':''}${pName(p)} · ${nm} nm · ${light} · ${exp}<br>${light==='OFF'?'OFF':`${fmt(signal[shotIdx(light,exp)][j])} − ${fmt(signal[shotIdx('OFF',exp)][j])} (OFF)`} = <b>${fmt(values[j])}</b></div>${action('full',t('Open in full graph','เปิดกราฟเต็ม'))}</div>`;
    $('#g-wave').onchange=e=>{demo.nm=+e.target.value;refresh();$('#g-wave').focus({preventScroll:true});};
    const point=$$('#g-lab circle')[j];point.setAttribute('r','4');point.setAttribute('fill','#d14e12');
  }
  function refresh(){
    $('#g-channel').innerHTML=channelInfo();
    $$('.g-chip button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.v===demo.nm)));
    if($('#g-wave'))lab();
  }
  function act({key,v,id},el){
    if(['sensor','protocol','practice'].includes(key)){document.getElementById(key).scrollIntoView();return;}
    if(key==='sample'||key==='full'){
      const full=key==='full';
      Object.assign(S,{illum:full?demo.light:'W',exp:full?demo.exp:'E2',norm:full&&demo.light==='OFF'?'raw':'dark',log:false,e2div:false});
      return openViewer(full?'OB0204':id,full?demo.p:null,{all:true,wave:WL.indexOf(full?demo.nm:460),trigger:el});
    }
    if(!Object.hasOwn(demo,key))return;
    demo[key]=['p','nm'].includes(key)?+v:v;
    refresh();
    if(key!=='nm')$(`#g-lab [data-key="${key}"][data-v="${v}"]`).focus({preventScroll:true});
  }
  return {home,methods,context,help,act};
})();

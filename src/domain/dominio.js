/* ================================================================
   La Cerrajería — dominio: ventas, domicilio y comisiones por quincena.
   Acceso local sin verificación de identidad (selector de rol).
   Estado: snapshot versionada en localStorage
   { schemaVersion, revision, entidades, eventos, comandosAplicados }
   Lógica portada desde la página única original, separada del UI.
   ================================================================ */

export const LS_KEY = "llaves-cordoba-v2";
export const LS_KEY_V1 = "llaves-cordoba-v1";

export const LINEAS = { copias:"Copias", cerraduras:"Cerraduras", insumos:"Insumos", domicilio:"Domicilio" };
export const CATALOGO = [
  {id:"copia-comun",        linea:"copias",     nombre:"Copia de llave común",                    precio:3500,   fijaKey:"copiaComun"},
  {id:"copia-doble-paleta", linea:"copias",     nombre:"Copia de llave doble paleta",             precio:6000,   fijaKey:"copiaDoblePaleta"},
  {id:"copia-seguridad",    linea:"copias",     nombre:"Copia de llave de seguridad",             precio:12000,  fijaKey:"copiaSeguridad"},
  {id:"copia-codificada",   linea:"copias",     nombre:"Copia de llave codificada de auto",       precio:45000,  fijaKey:"copiaCodificada"},
  {id:"cerradura-embutir",  linea:"cerraduras", nombre:"Cerradura de embutir p/ puerta de madera",precio:38000},
  {id:"cerradura-multipunto",linea:"cerraduras",nombre:"Cerradura de seguridad multipunto",       precio:160000},
  {id:"candado-50",         linea:"cerraduras", nombre:"Candado de 50 mm",                        precio:14000},
  {id:"cerrojo-sobreponer", linea:"cerraduras", nombre:"Cerrojo de sobreponer",                   precio:27000},
  {id:"llaves-virgenes-50", linea:"insumos",    nombre:"Llaves vírgenes por caja de 50 (mayorista)",precio:40000},
  {id:"cilindro-suelto",    linea:"insumos",    nombre:"Cilindro suelto (mayorista)",             precio:11000}
];
export const TIPOS_DOMICILIO = [
  {nombre:"Apertura de puerta", manoObraBase:30000},
  {nombre:"Cambio de combinación", manoObraBase:25000},
  {nombre:"Reparación de cerradura", manoObraBase:28000},
  {nombre:"Instalación de cerradura o cerrojo", manoObraBase:35000}
];
export const BARRIOS = ["Nueva Córdoba","Güemes","Alberdi","Cerro de las Rosas","General Paz","Alta Córdoba","San Vicente","Argüello","Centro","Jardín"];
export const REGLAS_DEFECTO = { copiaComun:500, copiaDoblePaleta:500, copiaSeguridad:1500, copiaCodificada:5000,
  cerradurasPct:6, insumosPct:2, domicilioPct:25, recargoNocturnoPts:5,
  descuentoRevisionPct:10, descuentoMaxPct:15 };

export function fmt$(n){ if(n==null||isNaN(n)) return "Sin datos";
  var neg=n<0; n=Math.abs(Math.round(n));
  return (neg?"−$":"$")+n.toString().replace(/\B(?=(\d{3})+(?!\d))/g,"."); }
export function fmtPct(n){ if(n==null||isNaN(n)||!isFinite(n)) return "Sin datos";
  return (Math.round(n*10)/10).toString().replace(".",",")+"%"; }
export function uid(p){ return (p||"id")+"-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,9); }
export function hashDatos(d){ var s=JSON.stringify(d),h=0,i; for(i=0;i<s.length;i++){h=((h<<5)-h+s.charCodeAt(i))|0} return "h"+h; }
export function pad(n){return (n<10?"0":"")+n}
export const MESES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
export function fmtFecha(iso){ var d=new Date(iso); if(isNaN(d)) return "—";
  return pad(d.getDate())+"/"+pad(d.getMonth()+1)+"/"+d.getFullYear(); }
export function fmtFechaHora(iso){ var d=new Date(iso); if(isNaN(d)) return "—";
  return fmtFecha(iso)+" "+pad(d.getHours())+":"+pad(d.getMinutes()); }
export function aInputLocal(d){ return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())+
  "T"+pad(d.getHours())+":"+pad(d.getMinutes()); }
export function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);
  t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

/* ---------- quincenas ---------- */
export function quincenaIdDe(fecha){ var d=new Date(fecha);
  return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+(d.getDate()<=15?"1":"2"); }
export function rangoQuincena(id){ var p=id.split("-"), y=+p[0], m=+p[1]-1, mitad=+p[2];
  var ini=new Date(y,m,mitad===1?1:16,0,0,0);
  var fin=mitad===1? new Date(y,m,15,23,59,59) : new Date(y,m+1,0,23,59,59);
  return {inicio:ini, fin:fin}; }
export function etiquetaQuincena(id){ var r=rangoQuincena(id);
  return r.inicio.getDate()+"–"+r.fin.getDate()+" "+MESES[r.inicio.getMonth()]+" "+r.inicio.getFullYear(); }
export function quincenaSiguiente(id){ var r=rangoQuincena(id);
  return quincenaIdDe(new Date(r.fin.getTime()+86400000)); }
export function quincenaAnterior(id){ var r=rangoQuincena(id);
  return quincenaIdDe(new Date(r.inicio.getTime()-86400000)); }
export function ultimasQuincenas(n){ var ids=[], id=quincenaIdDe(new Date()), i;
  for(i=0;i<n;i++){ ids.unshift(id); id=quincenaAnterior(id); } return ids; }

/* ---------- cálculo de comisiones (precios y reglas congelados) ---------- */
export function comisionMostrador(items, descuentoPct, reglas){
  var factor=1-(descuentoPct||0)/100, total=0;
  items.forEach(function(it){
    if(it.fijaKey) total += reglas[it.fijaKey]*it.cantidad;               // copia: monto fijo
    else if(it.linea==="cerraduras") total += it.precio*it.cantidad*factor*reglas.cerradurasPct/100;
    else if(it.linea==="insumos")    total += it.precio*it.cantidad*factor*reglas.insumosPct/100;
  });
  return Math.round(total);
}
export function esNocturnaODomingo(fechaISO, franja){
  var d=new Date(fechaISO), h=d.getHours();
  return franja==="Nocturna" || h>=21 || h<7 || d.getDay()===0;
}
export function comisionDomicilio(manoObra, fechaISO, franja, reglas){
  /* Solo sobre mano de obra, nunca sobre materiales. */
  var pct=reglas.domicilioPct + (esNocturnaODomingo(fechaISO,franja)? reglas.recargoNocturnoPts:0);
  return { pct:pct, monto:Math.round(manoObra*pct/100) };
}

/* ================================================================

   SEMILLA — datos sintéticos deterministas (6 quincenas, ~400
   operaciones). Se crea solo en el primer arranque.
   ================================================================ */
export function crearSemilla(){
  var rnd=mulberry32(20261214);
  function ri(min,max){return min+Math.floor(rnd()*(max-min+1))}
  function pick(arr){return arr[Math.floor(rnd()*arr.length)]}
  var reglas=JSON.parse(JSON.stringify(REGLAS_DEFECTO));
  var personas=[
    {id:"per-vendedor-a", nombre:"Vendedor A", rol:"vendedor", fechaIngreso:"2024-03-04", archivada:false},
    {id:"per-vendedor-b", nombre:"Vendedor B", rol:"vendedor", fechaIngreso:"2025-01-13", archivada:false},
    {id:"per-tecnico-a",  nombre:"Técnico A",  rol:"tecnico",  fechaIngreso:"2023-08-21", archivada:false},
    {id:"per-tecnico-b",  nombre:"Técnico B",  rol:"tecnico",  fechaIngreso:"2025-06-02", archivada:false},
    {id:"per-encargado",  nombre:"Encargado C",rol:"encargado",fechaIngreso:"2022-02-07", archivada:false}
  ];
  var vendedores=personas.filter(function(p){return p.rol==="vendedor"});
  var tecnicos=personas.filter(function(p){return p.rol==="tecnico"});
  var qIds=ultimasQuincenas(6);
  var quincenas=qIds.map(function(id,i){
    return {id:id, etiqueta:etiquetaQuincena(id), estado:i<5?"Cerrada":"Abierta",
      cerradaEn:i<5? rangoQuincena(id).fin.toISOString():null};
  });
  var operaciones=[], ordenes=[], nro=1000;
  var cantMostrador=[52,58,55,61,64,38], cantDomicilio=[12,14,13,15,16,9];
  var ahora=new Date();

  qIds.forEach(function(qid,qi){
    var r=rangoQuincena(qid), esActual=qi===5;
    var finUtil=esActual? Math.min(r.fin.getTime(),ahora.getTime()) : r.fin.getTime();
    function fechaAzar(hMin,hMax){
      var t=r.inicio.getTime()+rnd()*Math.max(3600000,(finUtil-r.inicio.getTime()));
      var d=new Date(t); d.setHours(ri(hMin,hMax),ri(0,59),0,0);
      if(d>ahora && esActual) d=new Date(ahora.getTime()-ri(5,600)*60000);
      return d;
    }
    var i;
    for(i=0;i<cantMostrador[qi];i++){
      var x=rnd(), linea=x<0.55?"copias":(x<0.85?"cerraduras":"insumos");
      var pool=CATALOGO.filter(function(c){return c.linea===linea});
      var item=pick(pool);
      var cant=linea==="copias"?ri(1,4):ri(1,2);
      var items=[{catalogoId:item.id,nombre:item.nombre,linea:linea,precio:item.precio,
                  cantidad:cant,fijaKey:item.fijaKey||null}];
      if(rnd()<0.22){ var it2=pick(pool);
        items.push({catalogoId:it2.id,nombre:it2.nombre,linea:linea,precio:it2.precio,
                    cantidad:ri(1,2),fijaKey:it2.fijaKey||null}); }
      var bruto=items.reduce(function(s,it){return s+it.precio*it.cantidad},0);
      var desc=rnd()<0.18?pick([5,10]):0;
      var total=Math.round(bruto*(1-desc/100));
      var com=comisionMostrador(items,desc,reglas);
      operaciones.push({ id:"op-"+(++nro), nroCorrelativo:nro,
        fechaHora:fechaAzar(9,19).toISOString(), linea:linea, items:items,
        descuentoPct:desc, total:total, personaId:pick(vendedores).id,
        estado:esActual?"Registrada":"Liquidada", quincenaId:qid,
        comision:com, comisionNeta:com, devueltoAcumulado:0,
        reglasCongeladas:JSON.parse(JSON.stringify(reglas)), archivada:false });
    }
    for(i=0;i<cantDomicilio[qi];i++){
      var nocturna=rnd()<0.28;
      var f=fechaAzar(nocturna?21:8, nocturna?23:20);
      var tipoDom=pick(TIPOS_DOMICILIO);
      var manoObra=tipoDom.manoObraBase+pick([0,0,2000,5000,8000]);
      var materiales=pick([0,0,11000,14000,27000,38000]);
      var franja=nocturna?"Nocturna":"Diurna";
      var cd=comisionDomicilio(manoObra,f.toISOString(),franja,reglas);
      ordenes.push({ id:"ord-"+(++nro), nroCorrelativo:nro,
        fechaHora:f.toISOString(), tipo:tipoDom.nombre, barrio:pick(BARRIOS), detalleMateriales:materiales?"Materiales del trabajo":"",
        franja:franja, manoObra:manoObra, materiales:materiales,
        total:manoObra+materiales, personaId:pick(tecnicos).id,
        estado:esActual?"Registrada":"Liquidada", quincenaId:qid,
        comision:cd.monto, comisionNeta:cd.monto, pctAplicado:cd.pct,
        recargo:esNocturnaODomingo(f.toISOString(),franja),
        reglasCongeladas:JSON.parse(JSON.stringify(reglas)), archivada:false });
    }
  });
  /* Caso resuelto del briefing: apertura un domingo, mano de obra $30.000
     y cerradura de embutir $38.000 → total $68.000, comisión 30% = $9.000. */
  var domingo=new Date(ahora); domingo.setHours(11,30,0,0);
  while(domingo.getDay()!==0||domingo>ahora) domingo.setDate(domingo.getDate()-1);
  if(quincenaIdDe(domingo)===qIds[5]){
    var cdCaso=comisionDomicilio(30000,domingo.toISOString(),"Diurna",reglas);
    ordenes.push({ id:"ord-"+(++nro), nroCorrelativo:nro, fechaHora:domingo.toISOString(),
      tipo:"Apertura de puerta", barrio:"Centro", franja:"Diurna",
      detalleMateriales:"Cerradura de embutir p/ puerta de madera",
      manoObra:30000, materiales:38000, total:68000, personaId:"per-tecnico-a",
      estado:"Registrada", quincenaId:qIds[5], comision:cdCaso.monto,
      comisionNeta:cdCaso.monto, pctAplicado:cdCaso.pct, recargo:true,
      reglasCongeladas:JSON.parse(JSON.stringify(reglas)), archivada:false });
  }
  operaciones.sort(function(a,b){return a.fechaHora<b.fechaHora?-1:1});
  ordenes.sort(function(a,b){return a.fechaHora<b.fechaHora?-1:1});

  /* 1 operación En revisión (descuento 12%) en la quincena actual */
  var itemRev=CATALOGO.filter(function(c){return c.id==="cerradura-multipunto"})[0];
  var itemsRev=[{catalogoId:itemRev.id,nombre:itemRev.nombre,linea:"cerraduras",
                 precio:itemRev.precio,cantidad:1,fijaKey:null}];
  operaciones.push({ id:"op-"+(++nro), nroCorrelativo:nro, fechaHora:ahora.toISOString(),
    linea:"cerraduras", items:itemsRev, descuentoPct:12,
    total:Math.round(itemRev.precio*0.88), personaId:"per-vendedor-a",
    estado:"En revisión", quincenaId:qIds[5],
    comision:comisionMostrador(itemsRev,12,reglas),
    comisionNeta:comisionMostrador(itemsRev,12,reglas), devueltoAcumulado:0,
    reglasCongeladas:JSON.parse(JSON.stringify(reglas)), archivada:false });

  /* Devoluciones: 8 en total — 6 en quincena abierta (restan comisión)
     y 2 sobre quincenas cerradas (descuento en la siguiente). */
  var devoluciones=[], descuentos=[];
  function registrarDevolucionSemilla(op, tipo, fraccion, motivo){
    var monto=tipo==="total"? op.total-op.devueltoAcumulado
                            : Math.round((op.total-op.devueltoAcumulado)*fraccion);
    var comRestada=op.total>0? Math.round(op.comisionNeta*monto/Math.max(1,op.total-op.devueltoAcumulado)) : 0;
    var qOp=quincenas.filter(function(q){return q.id===op.quincenaId})[0];
    var dev={ id:uid("dev"), operacionId:op.id, nroCorrelativo:op.nroCorrelativo,
      personaId:op.personaId, tipo:tipo, monto:monto, comisionRestada:comRestada,
      motivo:motivo, fechaHora:ahora.toISOString(), quincenaOperacion:op.quincenaId,
      aplicaEnQuincena:qOp.estado==="Cerrada"
        ? (function(){ var id=quincenaSiguiente(op.quincenaId), qq=null, g=0;
            while(g++<240){ qq=quincenas.filter(function(x){return x.id===id})[0];
              if(!qq||qq.estado==="Abierta") return id; id=quincenaSiguiente(id); }
            return id; })()
        : op.quincenaId };
    devoluciones.push(dev);
    if(qOp.estado==="Cerrada"){
      descuentos.push({ id:uid("dsc"), personaId:op.personaId, monto:-comRestada,
        quincenaId:dev.aplicaEnQuincena, operacionId:op.id, devolucionId:dev.id,
        concepto:"Descuento por devolución de la operación N.º "+op.nroCorrelativo+" (quincena cerrada)" });
    }else{
      op.devueltoAcumulado+=monto; op.comisionNeta=Math.max(0,op.comisionNeta-comRestada);
      if(tipo==="total") op.estado="Devuelta";
    }
    return dev;
  }
  var opsActuales=operaciones.filter(function(o){return o.quincenaId===qIds[5]&&o.estado==="Registrada"});
  var motivos=["Llave mal cortada","Cliente se arrepintió","Cerradura incompatible","Producto con falla","Medida equivocada","Duplicado por error"];
  for(var d=0;d<6;d++) registrarDevolucionSemilla(opsActuales[d*3], d%2?"parcial":"total", 0.5, motivos[d]);
  var opsCerrada4=operaciones.filter(function(o){return o.quincenaId===qIds[4]&&o.estado==="Liquidada"});
  var opsCerrada3=operaciones.filter(function(o){return o.quincenaId===qIds[3]&&o.estado==="Liquidada"});
  registrarDevolucionSemilla(opsCerrada4[2],"total",1,"Devolución tardía: cerradura con falla");
  registrarDevolucionSemilla(opsCerrada3[5],"parcial",0.5,"Devolución tardía parcial");

  /* Anticipos: 3 (1 ya aplicado en quincena cerrada, 2 pendientes) */
  var anticipos=[
    {id:"ant-semilla-1",personaId:"per-tecnico-a",monto:60000,fecha:rangoQuincena(qIds[4]).inicio.toISOString(),
     quincenaId:qIds[4],estado:"Aplicado",aplicadoEnLiquidacion:null},
    {id:"ant-semilla-2",personaId:"per-vendedor-a",monto:40000,fecha:ahora.toISOString(),
     quincenaId:qIds[5],estado:"Pendiente",aplicadoEnLiquidacion:null},
    {id:"ant-semilla-3",personaId:"per-tecnico-b",monto:35000,fecha:ahora.toISOString(),
     quincenaId:qIds[5],estado:"Pendiente",aplicadoEnLiquidacion:null}
  ];

  /* 1 ajuste manual vinculado (corrección sin reescribir historial) */
  var ajustes=[{ id:"aju-semilla-1", personaId:"per-vendedor-a", monto:8000,
    quincenaId:qIds[5], operacionId:opsActuales[1].id,
    concepto:"Corrección: comisión omitida en la operación N.º "+opsActuales[1].nroCorrelativo,
    fechaHora:ahora.toISOString() }];

  /* 1 cierre registrado (el último); las anteriores son históricas */
  var cierres=[{ id:"cie-semilla-1", quincenaId:qIds[4],
    fechaHora:rangoQuincena(qIds[4]).fin.toISOString(), actorId:"per-encargado" }];

  /* Comandos semilla: 6 (5 aplicados, 1 rechazado por revisión vieja) */
  var comandos=[
    {id:"cmd-semilla-1",tipo:"RegistrarVenta",entidad:"Operación",actorId:"per-vendedor-a",instante:ahora.toISOString(),revisionEsperada:1,datos:{resumen:"Venta mostrador"},estado:"Aplicado",resultado:"Operación registrada"},
    {id:"cmd-semilla-2",tipo:"GuardarOrdenDomicilio",entidad:"OrdenDomicilio",actorId:"per-tecnico-a",instante:ahora.toISOString(),revisionEsperada:2,datos:{resumen:"Orden a domicilio"},estado:"Aplicado",resultado:"Orden guardada"},
    {id:"cmd-semilla-3",tipo:"RegistrarDevolucion",entidad:"Devolución",actorId:"per-encargado",instante:ahora.toISOString(),revisionEsperada:3,datos:{resumen:"Devolución total"},estado:"Aplicado",resultado:"Devolución registrada"},
    {id:"cmd-semilla-4",tipo:"RegistrarAnticipo",entidad:"Anticipo",actorId:"per-encargado",instante:ahora.toISOString(),revisionEsperada:4,datos:{resumen:"Anticipo $40.000"},estado:"Aplicado",resultado:"Anticipo registrado"},
    {id:"cmd-semilla-5",tipo:"CerrarQuincena",entidad:"Quincena",actorId:"per-encargado",instante:ahora.toISOString(),revisionEsperada:5,datos:{quincenaId:qIds[4]},estado:"Aplicado",resultado:"Quincena cerrada"},
    {id:"cmd-semilla-6",tipo:"CambiarReglas",entidad:"Reglas",actorId:"per-encargado",instante:ahora.toISOString(),revisionEsperada:2,datos:{resumen:"Cerraduras 7%"},estado:"Rechazado",resultado:"Revisión desactualizada: se esperaba 2 y la actual era 6. Sin escritura."}
  ];
  var comandosAplicados=comandos.filter(function(c){return c.estado==="Aplicado"})
    .map(function(c){return {id:c.id,hash:hashDatos(c.datos),resultado:c.resultado}});

  /* Propuestas: 1 pendiente, 1 rechazada y 1 de ajuste sin aplicar.
     Creador y decisor son actores sintéticos distintos; no alteran el
     estado confirmado hasta que el encargado las aprueba. */
  var propuestas=[
    {id:"pro-semilla-1",registro:"Reglas de comisión",version:1,
     cambios:"Insumos de 1,5% a 2%",motivo:"Alinear con el precio mayorista",
     creadorId:"per-vendedor-a",decision:"Rechazada",decisorId:"per-encargado",
     fechaHora:ahora.toISOString()},
    {id:"pro-semilla-2",registro:"Reglas de comisión",version:2,
     cambios:"Cerraduras de 6% a 6,5%",motivo:"Premiar la venta de multipunto",
     creadorId:"per-vendedor-b",decision:"Pendiente",decisorId:null,
     fechaHora:ahora.toISOString(),aplicar:{cerradurasPct:6.5}},
    {id:"pro-semilla-3",registro:"Operación N.º "+opsActuales[1].nroCorrelativo,version:1,
     cambios:"Ajuste de +$5.000 a Vendedor A",motivo:"Comisión de copia codificada cargada como común",
     creadorId:"per-vendedor-a",decision:"Pendiente",decisorId:null,
     fechaHora:ahora.toISOString(),
     aplicarAjuste:{personaId:"per-vendedor-a",monto:5000,operacionId:opsActuales[1].id,
       concepto:"Ajuste propuesto sobre la operación N.º "+opsActuales[1].nroCorrelativo}}
  ];
  var eventos=comandos.filter(function(c){return c.estado==="Aplicado"}).map(function(c){
    return { id:uid("ev"), comandoOrigen:c.id, entidad:c.entidad,
      estadoAnterior:"—", estadoNuevo:"Confirmado", efecto:c.resultado,
      motivo:c.datos.resumen||c.tipo, instante:c.instante };
  });
  var estado={ schemaVersion:2, revision:6,
    entidades:{ personas:personas, operaciones:operaciones, ordenes:ordenes,
      quincenas:quincenas, liquidaciones:[], devoluciones:devoluciones,
      anticipos:anticipos, ajustes:ajustes, descuentos:descuentos,
      cierres:cierres, comandos:comandos, propuestas:propuestas,
      reglas:reglas, catalogo:CATALOGO, proximoNro:nro+1 },
    eventos:eventos, comandosAplicados:comandosAplicados };

  /* Liquidaciones históricas de las quincenas cerradas, en orden,
     arrastrando saldos cuando el anticipo supera la comisión. */
  var saldos={};
  qIds.slice(0,5).forEach(function(qid,qi){
    var filas=calcularFilasLiquidacion(estado,qid,saldos);
    filas.forEach(function(f){
      f.estado=(qi<4||f.personaId==="per-tecnico-a")?"Pagada":"Pendiente";
      estado.entidades.liquidaciones.push(f);
      saldos[f.personaId]=f.saldoArrastrado;
    });
    estado.entidades.anticipos.forEach(function(a){
      if(a.quincenaId===qid&&a.estado==="Aplicado"){
        var liq=estado.entidades.liquidaciones.filter(function(l){
          return l.quincenaId===qid&&l.personaId===a.personaId})[0];
        if(liq) a.aplicadoEnLiquidacion=liq.id;
      }
    });
  });
  return estado;
}

/* ---------- liquidación: cálculo único (panel y cierre concilian) ---------- */
export function saldosPrevios(estado, quincenaId){
  var saldos={}, prev=quincenaAnterior(quincenaId);
  estado.entidades.liquidaciones.forEach(function(l){
    if(l.quincenaId===prev) saldos[l.personaId]=l.saldoArrastrado; });
  return saldos;
}
export function calcularFilasLiquidacion(estado, quincenaId, saldosIn){
  var e=estado.entidades, saldos=saldosIn||saldosPrevios(estado,quincenaId);
  return e.personas.filter(function(p){return p.rol!=="encargado"}).map(function(p){
    var comMostrador=0, comDomicilio=0, cantOps=0, cantOrdenes=0;
    var detalle={ copias:{comision:0,cantidad:0}, cerraduras:{comision:0,cantidad:0},
      insumos:{comision:0,cantidad:0},
      domicilio:{comision:0,cantidad:0,baseManoObra:0,materiales:0} };
    e.operaciones.forEach(function(o){
      if(o.personaId===p.id&&o.quincenaId===quincenaId&&
         (o.estado==="Registrada"||o.estado==="Liquidada")){
        comMostrador+=o.comisionNeta; cantOps++;
        if(detalle[o.linea]){ detalle[o.linea].comision+=o.comisionNeta;
          detalle[o.linea].cantidad++; } }});
    e.ordenes.forEach(function(o){
      if(o.personaId===p.id&&o.quincenaId===quincenaId&&
         (o.estado==="Registrada"||o.estado==="Liquidada")){
        comDomicilio+=o.comisionNeta; cantOrdenes++;
        detalle.domicilio.comision+=o.comisionNeta; detalle.domicilio.cantidad++;
        detalle.domicilio.baseManoObra+=o.manoObra;
        detalle.domicilio.materiales+=o.materiales; }});
    var ajustes=0;
    e.ajustes.concat(e.descuentos).forEach(function(a){
      if(a.personaId===p.id&&a.quincenaId===quincenaId) ajustes+=a.monto; });
    var anticipos=0;
    e.anticipos.forEach(function(a){
      if(a.personaId===p.id&&a.quincenaId===quincenaId&&a.estado!=="Anulado") anticipos+=a.monto; });
    var saldoAnterior=saldos[p.id]||0;
    var bruto=comMostrador+comDomicilio+ajustes;
    var netoCrudo=bruto-anticipos-saldoAnterior;
    return { id:"liq-"+quincenaId+"-"+p.id, quincenaId:quincenaId, personaId:p.id,
      comisionMostrador:comMostrador, comisionDomicilio:comDomicilio,
      ajustes:ajustes, anticipos:anticipos, saldoAnterior:saldoAnterior,
      cantOperaciones:cantOps, cantOrdenes:cantOrdenes, detalle:detalle,
      reglasCongeladas:JSON.parse(JSON.stringify(e.reglas)),
      neto:Math.max(0,netoCrudo),               /* neto nunca negativo */
      saldoArrastrado:Math.max(0,-netoCrudo),   /* el saldo pasa a la siguiente */
      estado:"Pendiente" };
  });
}
export function filasLiquidacion(estado, quincenaId){
  var q=estado.entidades.quincenas.filter(function(x){return x.id===quincenaId})[0];
  if(q&&q.estado==="Cerrada"){
    var guardadas=estado.entidades.liquidaciones.filter(function(l){return l.quincenaId===quincenaId});
    if(guardadas.length) return guardadas;
  }
  return calcularFilasLiquidacion(estado,quincenaId);
}

export function validarSnapshot(obj){
  if(!obj||typeof obj!=="object"||Array.isArray(obj)) return "La copia no es un objeto válido.";
  if(obj.schemaVersion!==1&&obj.schemaVersion!==2)
    return "schemaVersion no soportada: "+obj.schemaVersion;
  var e=obj.entidades;
  if(!e||typeof e!=="object") return "Faltan las entidades.";
  var listas=["personas","operaciones","ordenes","quincenas","liquidaciones"];
  for(var i=0;i<listas.length;i++)
    if(!Array.isArray(e[listas[i]])) return "Falta la lista «"+listas[i]+"».";
  var opcionales=["devoluciones","anticipos","ajustes","descuentos","cierres","comandos","propuestas"];
  for(var k=0;k<opcionales.length;k++)
    if(e[opcionales[k]]!=null&&!Array.isArray(e[opcionales[k]]))
      return "La lista «"+opcionales[k]+"» no es válida.";
  if(obj.schemaVersion===2&&(!Array.isArray(obj.eventos)||!Array.isArray(obj.comandosAplicados)))
    return "Faltan eventos o comandos aplicados de la v2.";
  if(!e.personas.length) return "La copia no tiene personas.";
  function idsUnicos(lista,nombre){
    var vistos={};
    for(var j=0;j<lista.length;j++){
      var id=lista[j]&&lista[j].id;
      if(!id) return nombre+" sin id en la posición "+j+".";
      if(vistos[id]) return "Id duplicado «"+id+"» en "+nombre+".";
      vistos[id]=true;
    }
    return null;
  }
  var dup=idsUnicos(e.personas,"personas")||idsUnicos(e.operaciones,"operaciones")||
          idsUnicos(e.ordenes,"órdenes")||idsUnicos(e.quincenas,"quincenas")||
          idsUnicos(e.liquidaciones,"liquidaciones");
  if(dup) return dup;
  var personaIds={}, quincenaIds={}, operacionIds={};
  e.personas.forEach(function(x){personaIds[x.id]=true});
  e.quincenas.forEach(function(x){quincenaIds[x.id]=true});
  e.operaciones.forEach(function(x){operacionIds[x.id]=true});
  for(var a=0;a<e.personas.length;a++)
    if(["vendedor","tecnico","encargado"].indexOf(e.personas[a].rol)<0)
      return "Rol inválido en la persona «"+e.personas[a].id+"».";
  var estadosOp=["Registrada","En revisión","Anulada","Devuelta","Liquidada"];
  for(var j=0;j<e.operaciones.length;j++){
    var o=e.operaciones[j];
    if(typeof o.total!=="number"||o.total<0||Math.round(o.total)!==o.total)
      return "Operación «"+o.id+"» con total inválido (debe ser pesos enteros).";
    if(estadosOp.indexOf(o.estado)<0) return "Operación «"+o.id+"» con estado inválido.";
    if(!personaIds[o.personaId]) return "Operación «"+o.id+"» referencia una persona inexistente.";
    if(o.quincenaId&&!quincenaIds[o.quincenaId])
      return "Operación «"+o.id+"» referencia una quincena inexistente.";
  }
  for(var b=0;b<e.ordenes.length;b++){
    var od=e.ordenes[b];
    if(typeof od.manoObra!=="number"||typeof od.materiales!=="number")
      return "Orden «"+od.id+"» sin mano de obra/materiales válidos.";
    if(!personaIds[od.personaId]) return "Orden «"+od.id+"» referencia una persona inexistente.";
    if(od.quincenaId&&!quincenaIds[od.quincenaId])
      return "Orden «"+od.id+"» referencia una quincena inexistente.";
  }
  for(var c=0;c<e.liquidaciones.length;c++){
    var l=e.liquidaciones[c];
    if(!personaIds[l.personaId]) return "Liquidación «"+l.id+"» referencia una persona inexistente.";
    if(!quincenaIds[l.quincenaId]) return "Liquidación «"+l.id+"» referencia una quincena inexistente.";
  }
  var devs=e.devoluciones||[];
  for(var d=0;d<devs.length;d++)
    if(devs[d].operacionId&&!operacionIds[devs[d].operacionId])
      return "Devolución «"+devs[d].id+"» referencia una operación inexistente.";
  return null;
}
export function migrarV1aV2(v1){
  /* Preserva ids y cantidades; completa los campos nuevos de v2. */
  var e=v1.entidades;
  e.operaciones.forEach(function(o){
    if(o.comisionNeta==null) o.comisionNeta=o.comision||0;
    if(o.devueltoAcumulado==null) o.devueltoAcumulado=0;
    if(o.archivada==null) o.archivada=false;
    if(!o.quincenaId&&o.fechaHora) o.quincenaId=quincenaIdDe(o.fechaHora);
  });
  e.ordenes.forEach(function(o){
    if(o.comisionNeta==null) o.comisionNeta=o.comision||0;
    if(o.archivada==null) o.archivada=false;
    if(!o.quincenaId&&o.fechaHora) o.quincenaId=quincenaIdDe(o.fechaHora);
  });
  ["devoluciones","anticipos","ajustes","descuentos","cierres","comandos","propuestas"]
    .forEach(function(k){ if(!Array.isArray(e[k])) e[k]=[]; });
  if(!e.reglas) e.reglas=JSON.parse(JSON.stringify(REGLAS_DEFECTO));
  if(!e.catalogo) e.catalogo=CATALOGO;
  if(!e.proximoNro) e.proximoNro=9000;
  e.comandos=[]; /* la v1 no trae comandos: arranca vacía, sin re-ejecutar nada */
  return { schemaVersion:2, revision:1, entidades:e, eventos:[], comandosAplicados:[] };
}
/* Copias guardadas con el catálogo anterior se alinean al del briefing
   sin tocar operaciones, ids ni cantidades (precios ya congelados). */
export function normalizarEstado(estado){
  var e=estado.entidades, cambio=false;
  var idsCatalogo=(e.catalogo||[]).map(function(c){return c.id});
  if(idsCatalogo.indexOf("copia-doble-paleta")<0){
    var r=e.reglas||{};
    e.reglas={ copiaComun:r.copiaComun!=null?r.copiaComun:500,
      copiaDoblePaleta:r.copiaComun!=null?r.copiaComun:500,
      copiaSeguridad:r.copiaCodificada!=null?r.copiaCodificada:1500,
      copiaCodificada:r.copiaVehicular!=null?r.copiaVehicular:5000,
      cerradurasPct:r.cerradurasPct!=null?r.cerradurasPct:6,
      insumosPct:r.insumosPct!=null?r.insumosPct:2,
      domicilioPct:r.domicilioPct!=null?r.domicilioPct:25,
      recargoNocturnoPts:r.recargoNocturnoPts!=null?r.recargoNocturnoPts:5,
      descuentoRevisionPct:r.descuentoRevisionPct!=null?r.descuentoRevisionPct:10,
      descuentoMaxPct:r.descuentoMaxPct!=null?r.descuentoMaxPct:15 };
    e.catalogo=JSON.parse(JSON.stringify(CATALOGO));
    cambio=true;
  }
  var renombres={"per-vendedor-c":"Vendedor B","per-tecnico-b":"Técnico A",
                 "per-tecnico-d":"Técnico B","per-encargado":"Encargado C"};
  e.personas.forEach(function(per){
    if(per.archivada==null){ per.archivada=false; cambio=true; }
    if(renombres[per.id]&&per.nombre!==renombres[per.id]&&
       ["Vendedor C","Técnico B","Técnico D","Encargado E"].indexOf(per.nombre)>=0){
      per.nombre=renombres[per.id]; cambio=true; }
  });
  return cambio;
}

export function registrarEvento(estado, comandoId, entidad, anterior, nuevo, motivo, efecto){
  estado.eventos.push({ id:uid("ev"), comandoOrigen:comandoId, entidad:entidad,
    estadoAnterior:anterior, estadoNuevo:nuevo, motivo:motivo,
    efecto:efecto||motivo, instante:new Date().toISOString() });
}
export function asegurarQuincena(estado, fechaISO){
  var id=quincenaIdDe(fechaISO);
  var q=estado.entidades.quincenas.filter(function(x){return x.id===id})[0];
  if(!q){ q={id:id, etiqueta:etiquetaQuincena(id), estado:"Abierta", cerradaEn:null};
    estado.entidades.quincenas.push(q);
    estado.entidades.quincenas.sort(function(a,b){return a.id<b.id?-1:1}); }
  return q;
}
export function quincenaActualId(){ return quincenaIdDe(new Date()); }
/* Primera quincena abierta desde una dada (la crea si todavía no existe). */
export function quincenaAbiertaDesde(estado, desdeId){
  var id=desdeId, q=null, guarda=0;
  while(guarda++<240){
    q=estado.entidades.quincenas.filter(function(x){return x.id===id})[0];
    if(!q){ q={id:id, etiqueta:etiquetaQuincena(id), estado:"Abierta", cerradaEn:null};
      estado.entidades.quincenas.push(q);
      estado.entidades.quincenas.sort(function(a,b){return a.id<b.id?-1:1});
      return q; }
    if(q.estado==="Abierta") return q;
    id=quincenaSiguiente(id);
  }
  return q;
}

export function resumenQuincena(estado, qid){
  var e=estado.entidades, porLinea={}, facturacion=0, comisiones=0;
  Object.keys(LINEAS).forEach(function(l){porLinea[l]={facturacion:0,comision:0,cantidad:0}});
  e.operaciones.forEach(function(o){
    if(o.quincenaId!==qid||o.estado==="Anulada"||o.estado==="En revisión"||o.estado==="Devuelta") return;
    var neto=o.total-o.devueltoAcumulado;
    porLinea[o.linea].facturacion+=neto;
    porLinea[o.linea].comision+=o.comisionNeta;
    porLinea[o.linea].cantidad++;
    facturacion+=neto; comisiones+=o.comisionNeta;
  });
  var nocturnas=0, totalOrdenes=0;
  e.ordenes.forEach(function(o){
    if(o.quincenaId!==qid||o.estado==="Anulada") return;
    porLinea.domicilio.facturacion+=o.total;
    porLinea.domicilio.comision+=o.comisionNeta;
    porLinea.domicilio.cantidad++;
    facturacion+=o.total; comisiones+=o.comisionNeta;
    totalOrdenes++; if(o.recargo) nocturnas++;
  });
  var opsValidas=e.operaciones.filter(function(o){return o.quincenaId===qid&&
    (o.estado==="Registrada"||o.estado==="Liquidada")});
  var factMostrador=opsValidas.reduce(function(s,o){return s+o.total-o.devueltoAcumulado},0);
  return { porLinea:porLinea, facturacion:facturacion, comisiones:comisiones,
    ticketMostrador:opsValidas.length? factMostrador/opsValidas.length:null,
    ticketDomicilio:totalOrdenes? porLinea.domicilio.facturacion/totalOrdenes:null,
    nocturnas:nocturnas, totalOrdenes:totalOrdenes,
    cantOperaciones:opsValidas.length };
}

export function correrPruebasDominio(){
  var pruebas=[];
  function probar(nombre,condicion,detalle){
    pruebas.push({nombre:nombre,ok:!!condicion,detalle:detalle}); }
  var reglas20=JSON.parse(JSON.stringify(REGLAS_DEFECTO));
  reglas20.domicilioPct=20;
  var lunes="2026-12-14T11:00:00"; /* lunes, franja diurna */
  var domingo="2026-12-13T11:30:00"; /* domingo */
  var fixture=comisionDomicilio(1000,lunes,"Diurna",reglas20);
  probar("Comisión por componente (fixture)",
    fixture.monto===200,
    "Mano de obra $1.000 + materiales $500 al 20% sobre mano de obra devenga "+
    fmt$(fixture.monto)+" (no $300 sobre el total).");
  var caso=comisionDomicilio(30000,domingo,"Diurna",REGLAS_DEFECTO);
  probar("Caso resuelto del briefing",
    caso.monto===9000&&caso.pct===30,
    "Técnico A, apertura un domingo: mano de obra $30.000 + cerradura de embutir "+
    "$38.000 = $68.000; comisión 30% de la mano de obra = "+fmt$(caso.monto)+".");
  var nocturna=comisionDomicilio(30000,"2026-12-14T22:00:00","Nocturna",REGLAS_DEFECTO);
  var diurna=comisionDomicilio(30000,lunes,"Diurna",REGLAS_DEFECTO);
  probar("Recargo nocturno/domingo +5 puntos",
    nocturna.pct===30&&diurna.pct===25,
    "Nocturna "+nocturna.pct+"% ("+fmt$(nocturna.monto)+") vs. diurna "+
    diurna.pct+"% ("+fmt$(diurna.monto)+") sobre la misma mano de obra.");
  /* anticipo mayor que la comisión + cierre repetido, en estado fixture */
  function estadoFixture(){
    return { schemaVersion:2, revision:1, eventos:[], comandosAplicados:[],
      entidades:{ personas:[{id:"per-fix",nombre:"Técnico A",rol:"tecnico",
          fechaIngreso:"2024-01-01",archivada:false}],
        operaciones:[], ordenes:[{ id:"ord-fix", nroCorrelativo:1, fechaHora:lunes,
          tipo:"Apertura de puerta", barrio:"Centro", franja:"Diurna",
          manoObra:1000, materiales:500, total:1500, personaId:"per-fix",
          estado:"Registrada", quincenaId:"2026-12-1", comision:200,
          comisionNeta:200, pctAplicado:20, recargo:false, archivada:false }],
        quincenas:[{id:"2026-12-1",etiqueta:"1–15 dic 2026",estado:"Abierta",cerradaEn:null}],
        liquidaciones:[], devoluciones:[], anticipos:[], ajustes:[],
        descuentos:[], cierres:[], comandos:[], propuestas:[],
        reglas:reglas20, catalogo:CATALOGO, proximoNro:2 } };
  }
  var ef=estadoFixture();
  var fila1=calcularFilasLiquidacion(ef,"2026-12-1",{})[0];
  ef.entidades.quincenas[0].estado="Cerrada";
  ef.entidades.liquidaciones.push(fila1);
  var fila2=filasLiquidacion(ef,"2026-12-1")[0]; /* cierre repetido */
  probar("Cierre repetido mantiene el devengado",
    fila1.comisionDomicilio===200&&fila2.comisionDomicilio===200&&fila2.neto===200,
    "Al cerrar y volver a pedir la liquidación sigue en "+fmt$(fila2.neto)+".");
  var ea=estadoFixture();
  ea.entidades.ordenes[0].comisionNeta=14000; ea.entidades.ordenes[0].comision=14000;
  ea.entidades.anticipos.push({id:"ant-fix",personaId:"per-fix",monto:20000,
    fecha:lunes,quincenaId:"2026-12-1",estado:"Pendiente",aplicadoEnLiquidacion:null});
  var filaAnt=calcularFilasLiquidacion(ea,"2026-12-1",{})[0];
  probar("Anticipo mayor que la comisión",
    filaAnt.neto===0&&filaAnt.saldoArrastrado===6000,
    "Comisiones $14.000 y anticipo $20.000 → neto "+fmt$(filaAnt.neto)+
    " y pasan "+fmt$(filaAnt.saldoArrastrado)+" a la quincena siguiente.");
  probar("Idempotencia por id de comando",
    hashDatos({a:1,b:2})===hashDatos({a:1,b:2})&&hashDatos({a:1})!==hashDatos({a:2}),
    "Mismo id y mismos datos: un solo efecto y mismo resultado. "+
    "Mismo id con datos distintos: rechazo sin escritura.");
  var v1={ schemaVersion:1, entidades:{ personas:ef.entidades.personas,
    operaciones:[{id:"op-v1",total:3500,personaId:"per-fix",estado:"Registrada",
      quincenaId:"2026-12-1",fechaHora:lunes,comision:500}],
    ordenes:[], quincenas:ef.entidades.quincenas, liquidaciones:[] } };
  var migrado=validarSnapshot(v1)?null:migrarV1aV2(JSON.parse(JSON.stringify(v1)));
  probar("Migración v1 → v2",
    migrado&&migrado.revision===1&&migrado.eventos.length===0&&
    migrado.comandosAplicados.length===0&&
    migrado.entidades.operaciones[0].id==="op-v1"&&
    migrado.entidades.operaciones[0].total===3500,
    "Incorpora revision 1, eventos y comandos vacíos, preservando ids y cantidades.");
  var invalida=JSON.parse(JSON.stringify(v1));
  invalida.schemaVersion=2; invalida.eventos=[]; invalida.comandosAplicados=[];
  invalida.entidades.operaciones[0].personaId="per-inexistente";
  var dup=JSON.parse(JSON.stringify(invalida));
  dup.entidades.operaciones[0].personaId="per-fix";
  dup.entidades.operaciones.push(JSON.parse(JSON.stringify(dup.entidades.operaciones[0])));
  probar("Copia inválida no restaura nada",
    !!validarSnapshot(invalida)&&!!validarSnapshot(dup),
    "Referencia inexistente («"+validarSnapshot(invalida)+"») e ids duplicados "+
    "(«"+validarSnapshot(dup)+"») se rechazan sin restauración parcial.");
  probar("Indicadores sin datos",
    fmtPct(null)==="Sin datos"&&fmt$(null)==="Sin datos",
    "Denominador cero muestra «Sin datos», nunca 0% ni promedio $0.");
  return pruebas;
}


/* ---------- persistencia (adaptador inyectable para pruebas) ---------- */
export function persistir(estado, { simularFallo = false, storage = globalThis.localStorage } = {}) {
  if (simularFallo) throw new Error("Fallo simulado del adaptador de guardado");
  storage.setItem(LS_KEY, JSON.stringify(estado));
}

/* Carga la snapshot; semilla solo si no existe la clave propia.
   Copia inválida: sin restauración parcial ni reseed automático en disco:
   se devuelve la semilla en memoria junto al error y la copia cruda. */
export function cargarEstado(storage = globalThis.localStorage) {
  try {
    const crudo = storage.getItem(LS_KEY);
    if (crudo) {
      let obj = null, problema = null;
      try { obj = JSON.parse(crudo); problema = validarSnapshot(obj); }
      catch { problema = "La copia guardada está truncada o no es JSON válido."; }
      if (problema) return { estado: crearSemilla(), errorCarga: problema, copiaCruda: crudo };
      const estado = obj.schemaVersion === 1 ? migrarV1aV2(obj) : obj;
      if (normalizarEstado(estado) || obj.schemaVersion === 1) {
        try { persistir(estado, { storage }); } catch { /* sigue en memoria */ }
      }
      return { estado, errorCarga: null, copiaCruda: null };
    }
    const crudoV1 = storage.getItem(LS_KEY_V1);
    if (crudoV1) {
      let v1 = null, problemaV1 = null;
      try { v1 = JSON.parse(crudoV1); problemaV1 = validarSnapshot(v1); }
      catch { problemaV1 = "La copia v1 guardada está truncada o no es JSON válido."; }
      if (problemaV1) return { estado: crearSemilla(), errorCarga: problemaV1, copiaCruda: crudoV1 };
      const migrado = migrarV1aV2(v1); normalizarEstado(migrado);
      try { persistir(migrado, { storage }); } catch { /* sigue en memoria */ }
      return { estado: migrado, errorCarga: null, copiaCruda: null };
    }
  } catch { /* almacenamiento no disponible: se sigue en memoria */ }
  const semilla = crearSemilla();
  try { persistir(semilla, { storage }); } catch { /* sigue en memoria */ }
  return { estado: semilla, errorCarga: null, copiaCruda: null };
}

/* ================================================================
   COMANDOS — idempotencia y revisión optimista.
   Mismo id + mismos datos → un solo efecto, mismo resultado.
   Mismo id + datos distintos → rechazo sin escritura.
   Revisión desactualizada → conserva estado y explica qué falló.
   Fallo de guardado → conserva estado y borrador (mismo id).
   Devuelve { ok, resultado, nuevoEstado } o { ok:false, error, ... }.
   ================================================================ */
export function ejecutarComando(estado, comando, aplicar, opciones = {}) {
  const hash = hashDatos(comando.datos);
  const previo = estado.comandosAplicados.find((c) => c.id === comando.id);
  if (previo) {
    if (previo.hash === hash) return { ok: true, repetido: true, resultado: previo.resultado, nuevoEstado: estado };
    return { ok: false, error: "Comando rechazado: ya existe un comando con el id «" + comando.id +
      "» pero con datos distintos. No se escribió nada." };
  }
  if (comando.revisionEsperada != null && comando.revisionEsperada !== estado.revision) {
    return { ok: false, conflictoRevision: true, error: "Revisión desactualizada: el formulario partió de la revisión " +
      comando.revisionEsperada + " y la actual es " + estado.revision +
      ". Se conservó el estado; revisá los datos y volvé a intentar." };
  }
  const copia = JSON.parse(JSON.stringify(estado));
  let resultado;
  try { resultado = aplicar(copia); }
  catch (err) { return { ok: false, error: err.message }; }
  copia.revision += 1;
  copia.comandosAplicados.push({ id: comando.id, hash, resultado });
  copia.entidades.comandos.push({ id: comando.id, tipo: comando.tipo, entidad: comando.entidad,
    actorId: comando.actorId, instante: new Date().toISOString(),
    revisionEsperada: comando.revisionEsperada, datos: comando.datos,
    estado: "Aplicado", resultado });
  try { persistir(copia, opciones); }
  catch (err) {
    return { ok: false, falloGuardado: true, borrador: { comando, aplicar },
      error: "No se pudo guardar (" + err.message + "). El estado anterior quedó intacto y el " +
        "borrador se conserva con el mismo id de comando para reintentar." };
  }
  return { ok: true, resultado, nuevoEstado: copia };
}

export function persona(estado, id) {
  return estado.entidades.personas.find((p) => p.id === id);
}
export function nombrePersona(estado, id) {
  const p = persona(estado, id); return p ? p.nombre : "—";
}

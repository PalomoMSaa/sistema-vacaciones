document.addEventListener("DOMContentLoaded", function () {
    // PEGA AQUI TU URL DE GOOGLE APPS SCRIPT QUE TERMINA EN /exec
    const URL_GOOGLE_SHEETS = "https://script.google.com/macros/s/AKfycbz8EKUBirIRZlrGA-r2_uIUOO7lcPZwje6M5bMn2D7Lf2UAIC0m4X56hLohDPmnqtBNcQ/exec";


    var fechaActual = new Date();
    var indiceEdicion = -1;
    var indiceEdicionOperador = -1;
    var usuarioActual = null;
    var listaUsuariosBD = [];
    var registros = [];
    var nominaEmpleados = [];
    var coloresEmpleado = {};
    var feriados = [];

    function generarLogoPorDefecto() {
        var canvas = document.createElement("canvas");
        canvas.width = 160;
        canvas.height = 52;
        var ctx = canvas.getContext("2d");
        ctx.fillStyle = "#1b2a4a";
        ctx.fillRect(0, 0, 160, 52);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 15px Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("CORPORATIVO", 80, 26);
        return canvas.toDataURL("image/png");
    }

    var logoDefecto = generarLogoPorDefecto();
    document.getElementById("logoLogin").src = logoDefecto;
    document.getElementById("logoCorporativo").src = logoDefecto;

    try {
        var logoGuardado = localStorage.getItem("vac_logo_corp");
        if (logoGuardado && logoGuardado.indexOf("data:image") === 0) {
            document.getElementById("logoLogin").src = logoGuardado;
            document.getElementById("logoCorporativo").src = logoGuardado;
        }
    } catch (e) {}

    var paletaColores = ["#2563eb", "#7c3aed", "#d97706", "#0d9488", "#1b2a4a", "#c2410c", "#6d28d9", "#0f766e", "#0284c7", "#4f46e5"];
    var indiceColor = 0;

    var nombresMeses = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
    var diasSemana = ["D", "L", "M", "M", "J", "V", "S"];

   // Convierte fechas de Google Sheets (ISO, Date string o DD/MM/YYYY) a "YYYY-MM-DD"
    function limpiarFechaNube(valor) {
        if (!valor) return "";
        var str = String(valor).trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
        
        // Soporta formato DD/MM/YYYY o DD-MM-YYYY
        var matchLatam = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
        if (matchLatam) {
            var dia = matchLatam[1].padStart(2, "0");
            var mes = matchLatam[2].padStart(2, "0");
            var anio = matchLatam[3];
            return anio + "-" + mes + "-" + dia;
        }

        var fechaObj = new Date(str);
        if (!isNaN(fechaObj.getTime())) {
            var y = fechaObj.getFullYear();
            var m = String(fechaObj.getMonth() + 1).padStart(2, "0");
            var d = String(fechaObj.getDate()).padStart(2, "0");
            return y + "-" + m + "-" + d;
        }
        return str;
    }

    // 1. CARGAR DATOS DESDE GOOGLE SHEETS
    function cargarDesdeNube(mostrarAlerta) {
        var lblEstado = document.getElementById("estadoLogin");
        var lblNomina = document.getElementById("contadorNomina");
        var btnIngresar = document.getElementById("btnIngresar");

        if (URL_GOOGLE_SHEETS.indexOf("http") !== 0) {
            lblEstado.style.color = "#dc2626";
            lblEstado.textContent = "Falta pegar la URL de Google Sheets en app.js";
            return;
        }

        if (btnIngresar) {
            btnIngresar.disabled = true;
            btnIngresar.textContent = "Cargando datos...";
        }
        lblEstado.style.color = "#2563eb";
        lblEstado.textContent = "Conectando con Google Sheets...";
        if (lblNomina) lblNomina.textContent = "| Sincronizando con la nube...";

        fetch(URL_GOOGLE_SHEETS)
            .then(function (resp) { return resp.json(); })
            .then(function (datos) {
                listaUsuariosBD = datos.usuarios || [];

                nominaEmpleados = (datos.nomina || []).map(function (n) {
                    coloresEmpleado[(n.ITEM || "").toLowerCase()] = n.COLOR || "#2563eb";
                    return {
                        item: n.ITEM || "",
                        nombre: n.NOMBRE || "",
                        cargo: n.CARGO || "",
                        area: n.AREA || "General",
                        color: n.COLOR || "#2563eb"
                    };
                });

                feriados = (datos.feriados || []).map(function (f) {
                    return {
                        fecha: limpiarFechaNube(f.FECHA),
                        descripcion: f.DESCRIPCION || "",
                        categoria: f.CATEGORIA || "Nacional"
                    };
                });

                registros = (datos.registros || []).map(function (r) {
                    return {
                        id: r.ID || String(Date.now() + Math.random()),
                        item: (r.ITEM || "").trim(),
                        nombre: (r.NOMBRE || "").trim(),
                        cargo: (r.CARGO || "").trim(),
                        area: (r.AREA || r["ÁREA"] || "General").trim(),
                        tipo: (r.TIPO || "Vacacion").trim(),
                        inicio: limpiarFechaNube(r.INICIO),
                        fin: limpiarFechaNube(r.FIN),
                        diasHabiles: parseInt(r.DIAS || r["DÍAS"], 10) || 1,
                        color: (r.COLOR || "#2563eb").trim()
                    };
                });

                indiceColor = nominaEmpleados.length % paletaColores.length;
                document.getElementById("colorEmpleado").value = paletaColores[indiceColor];

                if (btnIngresar) {
                    btnIngresar.disabled = false;
                    btnIngresar.textContent = "Ingresar al Sistema";
                }

                lblEstado.style.color = "#16a34a";
                lblEstado.textContent = "Base de datos conectada (" + listaUsuariosBD.length + " usuarios activos)";

                if (usuarioActual) {
                    aplicarPermisosUsuario();
                    actualizarListaEmpleadosUI();
                    renderizarTodo();
                }
                if (mostrarAlerta) alert("Datos sincronizados correctamente con Google Sheets.");
            })
            .catch(function (err) {
                console.error(err);
                if (btnIngresar) {
                    btnIngresar.disabled = false;
                    btnIngresar.textContent = "Ingresar al Sistema";
                }
                lblEstado.style.color = "#dc2626";
                lblEstado.textContent = "Error de conexion con Google Sheets. Verifica tu internet o la URL.";
            });
    }

    // 2. GUARDAR TODOS LOS CAMBIOS EN GOOGLE SHEETS (Incluye Usuarios)
    function guardarEnNube() {
        var lblNomina = document.getElementById("contadorNomina");
        lblNomina.textContent = "| Guardando en Google Sheets...";

        var payload = {
            accion: "GUARDAR_TODO",
            registros: registros.map(function (r) {
                return {
                    ID: r.id || String(Date.now()),
                    ITEM: r.item,
                    NOMBRE: r.nombre,
                    CARGO: r.cargo,
                    AREA: r.area,
                    TIPO: r.tipo,
                    INICIO: r.inicio,
                    FIN: r.fin,
                    DIAS: r.diasHabiles,
                    COLOR: r.color
                };
            }),
            nomina: nominaEmpleados.map(function (n) {
                return {
                    ITEM: n.item,
                    NOMBRE: n.nombre,
                    CARGO: n.cargo,
                    AREA: n.area,
                    COLOR: n.color
                };
            }),
            feriados: feriados.map(function (f) {
                return {
                    FECHA: f.fecha,
                    DESCRIPCION: f.descripcion,
                    CATEGORIA: f.categoria
                };
            }),
            usuarios: listaUsuariosBD
        };

        fetch(URL_GOOGLE_SHEETS, {
            method: "POST",
            body: JSON.stringify(payload)
        })
            .then(function (resp) { return resp.json(); })
            .then(function () {
                lblNomina.textContent = "| Guardado en la nube | Nomina: " + nominaEmpleados.length + " empleados";
            })
            .catch(function (err) {
                console.error(err);
                alert("Hubo un problema al guardar en Google Sheets. Revisa tu conexion.");
            });
    }

    // 3. INICIO Y CIERRE DE SESION
    document.getElementById("btnIngresar").addEventListener("click", iniciarSesion);
    document.getElementById("loginClave").addEventListener("keyup", function (e) {
        if (e.key === "Enter") iniciarSesion();
    });

    function iniciarSesion() {
        var userIn = document.getElementById("loginUsuario").value.trim().toLowerCase();
        var passIn = document.getElementById("loginClave").value.trim();

        if (!userIn || !passIn) {
            alert("Ingresa tu usuario y contraseña.");
            return;
        }

        if (listaUsuariosBD.length === 0) {
            alert("Espera un momento a que conecte la base de datos o verifica tu URL.");
            return;
        }

        var encontrado = null;
        for (var i = 0; i < listaUsuariosBD.length; i++) {
            var u = listaUsuariosBD[i];
            if ((u.USUARIO || "").trim().toLowerCase() === userIn && (u.CLAVE || "").trim() === passIn) {
                encontrado = u;
                break;
            }
        }

        if (!encontrado) {
            alert("Usuario o contraseña incorrectos.");
            return;
        }

        usuarioActual = {
            usuario: encontrado.USUARIO,
            nombre: encontrado.NOMBRE_OPERADOR || encontrado.USUARIO,
            rol: (encontrado.ROL || "OPERADOR").toUpperCase(),
            area: (encontrado.AREA_ASIGNADA || "").trim()
        };

        document.getElementById("pantallaLogin").style.display = "none";
        document.getElementById("appPrincipal").style.display = "block";

        aplicarPermisosUsuario();
        actualizarListaEmpleadosUI();
        renderizarTodo();
    }

    document.getElementById("btnCerrarSesion").addEventListener("click", function () {
        usuarioActual = null;
        document.getElementById("loginClave").value = "";
        document.getElementById("appPrincipal").style.display = "none";
        document.getElementById("pantallaLogin").style.display = "flex";
    });

    function aplicarPermisosUsuario() {
        var esAdmin = (usuarioActual.rol === "ADMIN");
        var elementosAdmin = document.querySelectorAll(".solo-admin");

        for (var i = 0; i < elementosAdmin.length; i++) {
            elementosAdmin[i].style.display = esAdmin ? "" : "none";
        }

        var infoSesion = document.getElementById("infoSesionUsuario");
        var textoArea = esAdmin ? "Todas las Areas" : "Area: " + usuarioActual.area;
        infoSesion.innerHTML = "Operador: <strong>" + usuarioActual.nombre + "</strong> <span class='badge-rol'>" + usuarioActual.rol + " - " + textoArea + "</span>";
    }

    document.getElementById("btnSincronizar").addEventListener("click", function () {
        cargarDesdeNube(true);
    });

    // 4. GESTION DE OPERADORES DESDE LA INTERFAZ (SOLO ADMIN)
    document.getElementById("opRol").addEventListener("change", function () {
    var selectArea = document.getElementById("opArea");
    if (this.value === "ADMIN") {
        selectArea.value = "TODAS";
    } else if (selectArea.value === "TODAS" && selectArea.options.length > 1) {
        selectArea.selectedIndex = 1;
    }
});
document.getElementById("btnGuardarOperador").addEventListener("click", function () {
var usuario = document.getElementById("opUsuario").value.trim().toLowerCase();
var clave = document.getElementById("opClave").value.trim();
var nombre = document.getElementById("opNombre").value.trim();
var rol = document.getElementById("opRol").value;
var area = document.getElementById("opArea").value;
if (!usuario || !clave || !nombre) {
alert("Completa el Usuario, la Contraseña y el Nombre del Encargado.");
return;
}
if (rol === "OPERADOR" && (!area || area === "TODAS")) {
alert("Debes asignar un Area especifica al Operador.");
return;
}
// Evitar duplicados de nombre de usuario
for (var i = 0; i < listaUsuariosBD.length; i++) {
if (i !== indiceEdicionOperador && (listaUsuariosBD[i].USUARIO || "").toLowerCase() === usuario) {
alert("El usuario '" + usuario + "' ya existe. Elige otro nombre de acceso.");
return;
}
}
var nuevoOp = {
USUARIO: usuario,
CLAVE: clave,
NOMBRE_OPERADOR: nombre,
ROL: rol,
AREA_ASIGNADA: rol === "ADMIN" ? "TODAS" : area
};
if (indiceEdicionOperador === -1) {
listaUsuariosBD.push(nuevoOp);
} else {
listaUsuariosBD[indiceEdicionOperador] = nuevoOp;
indiceEdicionOperador = -1;
restaurarFormOperador();
}
guardarEnNube();
limpiarFormOperador();
renderizarTablaOperadores();
});
function renderizarTablaOperadores() {
var tbody = document.getElementById("tablaOperadores");
if (!tbody) return;
tbody.innerHTML = "";
for (var i = 0; i < listaUsuariosBD.length; i++) {
var op = listaUsuariosBD[i];
var tr = document.createElement("tr");
var tdUser = document.createElement("td");
tdUser.innerHTML = "" + op.USUARIO + "";
var tdClave = document.createElement("td");
tdClave.textContent = op.CLAVE;
var tdNom = document.createElement("td");
tdNom.textContent = op.NOMBRE_OPERADOR;
var tdRol = document.createElement("td");
var badge = document.createElement("span");
badge.className = "badge-feriado " + (op.ROL === "ADMIN" ? "cat-Nacional" : "cat-Institucional");
badge.textContent = op.ROL;
tdRol.appendChild(badge);
var tdArea = document.createElement("td");
tdArea.innerHTML = "" + op.AREA_ASIGNADA + "";
var tdAcc = document.createElement("td");
var btnEd = document.createElement("button");
btnEd.type = "button";
btnEd.className = "btn btn-azul btn-edit-op";
btnEd.setAttribute("data-index", i);
btnEd.textContent = "Editar";
btnEd.style.marginRight = "4px";
tdAcc.appendChild(btnEd);
// Evitar que el admin elimine su propio usuario activo
if (usuarioActual && op.USUARIO.toLowerCase() !== usuarioActual.usuario.toLowerCase()) {
var btnDel = document.createElement("button");
btnDel.type = "button";
btnDel.className = "btn btn-rojo btn-del-op";
btnDel.setAttribute("data-index", i);
btnDel.textContent = "Eliminar";
tdAcc.appendChild(btnDel);
}
tr.appendChild(tdUser);
tr.appendChild(tdClave);
tr.appendChild(tdNom);
tr.appendChild(tdRol);
tr.appendChild(tdArea);
tr.appendChild(tdAcc);
tbody.appendChild(tr);
}
}
function cargarEdicionOperador(idx) {
var op = listaUsuariosBD[idx];
document.getElementById("opUsuario").value = op.USUARIO;
document.getElementById("opClave").value = op.CLAVE;
document.getElementById("opNombre").value = op.NOMBRE_OPERADOR;
document.getElementById("opRol").value = op.ROL;
document.getElementById("opArea").value = op.AREA_ASIGNADA;
indiceEdicionOperador = idx;
var btn = document.getElementById("btnGuardarOperador");
btn.textContent = "Actualizar Usuario";
btn.className = "btn btn-naranja";
document.getElementById("btnCancelarOperador").style.display = "inline-block";
}
function restaurarFormOperador() {
var btn = document.getElementById("btnGuardarOperador");
btn.textContent = "+ Guardar Usuario";
btn.className = "btn btn-azul-corp";
document.getElementById("btnCancelarOperador").style.display = "none";
}
function limpiarFormOperador() {
document.getElementById("opUsuario").value = "";
document.getElementById("opClave").value = "";
document.getElementById("opNombre").value = "";
document.getElementById("opRol").value = "OPERADOR";
}
document.getElementById("btnCancelarOperador").addEventListener("click", function () {
indiceEdicionOperador = -1;
restaurarFormOperador();
limpiarFormOperador();
});
document.getElementById("tablaOperadores").addEventListener("click", function (e) {
if (e.target.classList.contains("btn-edit-op")) {
cargarEdicionOperador(parseInt(e.target.getAttribute("data-index"), 10));
}
if (e.target.classList.contains("btn-del-op")) {
var idx = parseInt(e.target.getAttribute("data-index"), 10);
if (confirm("Deseas revocar el acceso al usuario '" + listaUsuariosBD[idx].USUARIO + "'?")) {
if (indiceEdicionOperador === idx) {
indiceEdicionOperador = -1;
restaurarFormOperador();
limpiarFormOperador();
}
listaUsuariosBD.splice(idx, 1);
guardarEnNube();
renderizarTablaOperadores();
}
}
});
// 5. IMPORTAR NOMINA OFICIAL DE RRHH DESDE CSV O TXT (SOLO ADMIN)
document.getElementById("inputEmpleados").addEventListener("change", function (e) {
var archivo = e.target.files[0];
if (!archivo) return;
var lector = new FileReader();
lector.onload = function (evento) {
var contenido = evento.target.result;
var lineas = contenido.split(/\r?\n/);
var importados = 0;
for (var i = 0; i < lineas.length; i++) {
var linea = lineas[i].trim();
if (!linea) continue;
var separador = ";";
if (linea.indexOf(";") === -1 && linea.indexOf("\t") !== -1) separador = "\t";
else if (linea.indexOf(";") === -1 && linea.indexOf(",") !== -1) separador = ",";
var cols = linea.split(separador);
if (cols.length >= 2) {
var item = cols[0].replace(/"/g, "").trim();
var nombre = cols[1].replace(/"/g, "").trim();
var cargo = cols[2] ? cols[2].replace(/"/g, "").trim() : "Sin Cargo";
var area = cols[3] ? cols[3].replace(/"/g, "").trim() : "General";
if (nombre.toLowerCase() === "nombre" || item.toLowerCase() === "item") continue;
var claveItem = item.toLowerCase();
if (!coloresEmpleado[claveItem]) {
coloresEmpleado[claveItem] = paletaColores[indiceColor];
indiceColor = (indiceColor + 1) % paletaColores.length;
}
var existeIdx = -1;
for (var j = 0; j < nominaEmpleados.length; j++) {
if (nominaEmpleados[j].item.toLowerCase() === claveItem) {
existeIdx = j;
break;
}
}
var empObj = { item: item, nombre: nombre, cargo: cargo, area: area, color: coloresEmpleado[claveItem] };
if (existeIdx !== -1) nominaEmpleados[existeIdx] = empObj;
else nominaEmpleados.push(empObj);
importados++;
}
}
guardarEnNube();
actualizarListaEmpleadosUI();
renderizarTodo();
alert("Se subieron " + importados + " empleados a Google Sheets.");
e.target.value = "";
};
lector.readAsText(archivo, "UTF-8");
});
// AUTOCOMPLETAR DATOS AL INGRESAR EL CODIGO (ITEM)
document.getElementById("itemEmpleado").addEventListener("input", function () {
var val = this.value.trim().toLowerCase();
var encontrado = null;
var esAdmin = (usuarioActual && usuarioActual.rol === "ADMIN");
for (var i = 0; i < nominaEmpleados.length; i++) {
var emp = nominaEmpleados[i];
if (!esAdmin && emp.area.toLowerCase() !== usuarioActual.area.toLowerCase()) continue;
if (emp.item.toLowerCase() === val) {
encontrado = emp;
break;
}
}
if (encontrado) {
document.getElementById("nombreEmpleado").value = encontrado.nombre;
document.getElementById("cargoEmpleado").value = encontrado.cargo;
document.getElementById("areaEmpleado").value = encontrado.area;
document.getElementById("colorEmpleado").value = encontrado.color;
} else {
document.getElementById("nombreEmpleado").value = "";
document.getElementById("cargoEmpleado").value = "";
document.getElementById("areaEmpleado").value = "";
}
});
function actualizarListaEmpleadosUI() {
        var datalist = document.getElementById("listaItemsData");
        var filtroArea = document.getElementById("filtroArea");
        var selectOpArea = document.getElementById("opArea");
        var esAdmin = (usuarioActual && usuarioActual.rol === "ADMIN");
        var areaSeleccionada = esAdmin ? filtroArea.value : usuarioActual.area;

        datalist.innerHTML = "";
        var areasUnicas = {};

        for (var i = 0; i < nominaEmpleados.length; i++) {
            var emp = nominaEmpleados[i];
            if (emp.area) areasUnicas[emp.area.trim().toUpperCase()] = true;

            if (!esAdmin && emp.area.toLowerCase() !== usuarioActual.area.toLowerCase()) continue;

            var opt = document.createElement("option");
            opt.value = emp.item;
            opt.textContent = emp.nombre + " - " + emp.cargo + " (" + emp.area + ")";
            datalist.appendChild(opt);
        }

        // Incluir tambien areas de registros previos si existen
        for (var r = 0; r < registros.length; r++) {
            if (registros[r].area) areasUnicas[registros[r].area.trim().toUpperCase()] = true;
        }

        var listaAreasOrdenadas = Object.keys(areasUnicas).sort();

        // Llenar el desplegable Area Asignada en la seccion de Operadores
        if (selectOpArea) {
            var valActualOp = selectOpArea.value;
            selectOpArea.innerHTML = '<option value="TODAS">TODAS (Solo Admin)</option>';
            listaAreasOrdenadas.forEach(function (area) {
                var opt = document.createElement("option");
                opt.value = area;
                opt.textContent = area;
                selectOpArea.appendChild(opt);
            });

            if (valActualOp && valActualOp !== "TODAS") {
                selectOpArea.value = valActualOp;
            } else if (document.getElementById("opRol").value === "OPERADOR" && listaAreasOrdenadas.length > 0) {
                selectOpArea.value = listaAreasOrdenadas[0];
            }
        }

        // Llenar el filtro de Area del historial y calendario
        if (esAdmin) {
            filtroArea.disabled = false;
            filtroArea.innerHTML = '<option value="">Todas las Areas</option>';
            listaAreasOrdenadas.forEach(function (area) {
                var optArea = document.createElement("option");
                optArea.value = area;
                optArea.textContent = area;
                filtroArea.appendChild(optArea);
            });
            filtroArea.value = areaSeleccionada;
        } else {
            filtroArea.innerHTML = '<option value="' + usuarioActual.area + '">' + usuarioActual.area + '</option>';
            filtroArea.value = usuarioActual.area;
            filtroArea.disabled = true;
        }

        document.getElementById("contadorNomina").textContent = "| Conectado a Google Sheets | Nomina: " + nominaEmpleados.length + " empleados";
    }

// RESPALDO LOCAL (JSON)
document.getElementById("btnGuardarRespaldo").addEventListener("click", function () {
var respaldo = {
fechaRespaldo: formatearFechaISO(new Date()),
nominaEmpleados: nominaEmpleados,
registros: registros,
feriados: feriados,
usuarios: listaUsuariosBD
};
var blob = new Blob([JSON.stringify(respaldo, null, 2)], { type: "application/json" });
var url = URL.createObjectURL(blob);
var a = document.createElement("a");
a.href = url;
a.download = "Respaldo_Nube_Vacaciones_" + formatearFechaISO(new Date()) + ".json";
a.click();
URL.revokeObjectURL(url);
});
// Logo corporativo
document.getElementById("inputLogo").addEventListener("change", function (e) {
var archivo = e.target.files[0];
if (!archivo) return;
var lector = new FileReader();
lector.onload = function (evento) {
document.getElementById("logoCorporativo").src = evento.target.result;
document.getElementById("logoLogin").src = evento.target.result;
try { localStorage.setItem("vac_logo_corp", evento.target.result); } catch (err) {}
};
lector.readAsDataURL(archivo);
});
function formatearFechaISO(fechaObj) {
var y = fechaObj.getFullYear();
var m = String(fechaObj.getMonth() + 1).padStart(2, "0");
var d = String(fechaObj.getDate()).padStart(2, "0");
return y + "-" + m + "-" + d;
}
function esDiaNoHabil(fechaStr, fechaObj) {
var diaSem = fechaObj.getDay();
if (diaSem === 0 || diaSem === 6) return true;
for (var i = 0; i < feriados.length; i++) {
if (feriados[i].fecha === fechaStr) return true;
}
return false;
}
function obtenerFechaFinCalculada(inicioStr, diasHabiles) {
if (!inicioStr || isNaN(diasHabiles) || diasHabiles < 1) return "";
var partes = inicioStr.split("-");
var cursor = new Date(parseInt(partes[0], 10), parseInt(partes[1], 10) - 1, parseInt(partes[2], 10));
var contados = 0;
var seguridad = 0;
while (contados < diasHabiles && seguridad < 1000) {
var isoActual = formatearFechaISO(cursor);
if (!esDiaNoHabil(isoActual, cursor)) {
contados++;
if (contados === diasHabiles) return isoActual;
}
cursor.setDate(cursor.getDate() + 1);
seguridad++;
}
return "";
}
function buscarSolapamiento(itemEmpleado, nombreEmpleado, inicioNuevo, finNuevo, indiceIgnorar) {
var itemBuscado = itemEmpleado.trim().toLowerCase();
var nombreBuscado = nombreEmpleado.trim().toLowerCase();
for (var i = 0; i < registros.length; i++) {
if (i === indiceIgnorar) continue;
var reg = registros[i];
var mismoItem = (itemBuscado && reg.item && reg.item.trim().toLowerCase() === itemBuscado);
var mismoNombre = (reg.nombre.trim().toLowerCase() === nombreBuscado);
if (mismoItem || mismoNombre) {
if (inicioNuevo <= reg.fin && finNuevo >= reg.inicio) {
return reg;
}
}
}
return null;
}
function recalcularFechaFin() {
var inicioStr = document.getElementById("fechaInicio").value;
var diasHabiles = parseInt(document.getElementById("diasSolicitados").value, 10);
document.getElementById("fechaFin").value = obtenerFechaFinCalculada(inicioStr, diasHabiles);
}
function recalcularTodosLosRegistros() {
for (var i = 0; i < registros.length; i++) {
var nuevaFin = obtenerFechaFinCalculada(registros[i].inicio, registros[i].diasHabiles);
if (nuevaFin) registros[i].fin = nuevaFin;
}
}
function obtenerTextoMotivoConIcono(tipo) {
if (tipo === "Vacacion") return "\uD83C\uDFD6 Vacacion";
if (tipo === "Permiso") return "\uD83D\uDCCB Permiso";
return "\uD83C\uDFE5 Baja Medica";
}
function renderizarTodo() {
    renderizarCalendario();
    renderizarFeriados();
    renderizarTabla();
    if (usuarioActual && usuarioActual.rol === "ADMIN") {
    renderizarTablaOperadores();
    }
}
function renderizarCalendario() {
var contenedorCalendario = document.getElementById("calendario");
var tituloPeriodo = document.getElementById("mesAnio");
var esAdmin = (usuarioActual && usuarioActual.rol === "ADMIN");
var areaFiltro = esAdmin ? document.getElementById("filtroArea").value : usuarioActual.area;
contenedorCalendario.innerHTML = "";
var inicioAnio = fechaActual.getFullYear();
var inicioMes = fechaActual.getMonth();
var fechaFinSemestre = new Date(inicioAnio, inicioMes + 5, 1);
tituloPeriodo.innerText = nombresMeses[inicioMes] + " " + inicioAnio + " - " + nombresMeses[fechaFinSemestre.getMonth()] + " " + fechaFinSemestre.getFullYear();
for (var offset = 0; offset < 6; offset++) {
var fechaMes = new Date(inicioAnio, inicioMes + offset, 1);
var anio = fechaMes.getFullYear();
var mes = fechaMes.getMonth();
var cardMes = document.createElement("div");
cardMes.className = "mes-card";
var headerMes = document.createElement("div");
headerMes.className = "mes-titulo";
headerMes.innerText = nombresMeses[mes] + " " + anio;
cardMes.appendChild(headerMes);
var gridMes = document.createElement("div");
gridMes.className = "mes-grid";
for (var s = 0; s < diasSemana.length; s++) {
var divSem = document.createElement("div");
divSem.className = "dia-semana";
divSem.innerText = diasSemana[s];
gridMes.appendChild(divSem);
}
var primerDiaMes = new Date(anio, mes, 1).getDay();
var diasEnMes = new Date(anio, mes + 1, 0).getDate();
for (var e = 0; e < primerDiaMes; e++) {
gridMes.appendChild(document.createElement("div"));
}
for (var dia = 1; dia <= diasEnMes; dia++) {
var divDia = document.createElement("div");
var fechaObj = new Date(anio, mes, dia);
var diaSemanaActual = fechaObj.getDay();
var fechaEvaluar = formatearFechaISO(fechaObj);
var esFinde = (diaSemanaActual === 0 || diaSemanaActual === 6);
var feriadoHoy = null;
for (var f = 0; f < feriados.length; f++) {
if (feriados[f].fecha === fechaEvaluar) {
feriadoHoy = feriados[f];
break;
}
}
var clases = "dia";
if (esFinde) clases += " fin-de-semana";
if (feriadoHoy) clases += " dia-feriado";
divDia.className = clases;
divDia.innerHTML = '' + dia + '';
if (feriadoHoy) {
var badgeFer = document.createElement("span");
badgeFer.className = "etiqueta-feriado";
badgeFer.textContent = "\uD83D\uDEA9 " + feriadoHoy.descripcion;
divDia.appendChild(badgeFer);
}
if (!esFinde && !feriadoHoy) {
for (var r = 0; r < registros.length; r++) {
var reg = registros[r];
if (areaFiltro && reg.area.toLowerCase() !== areaFiltro.toLowerCase()) continue;
if (fechaEvaluar >= reg.inicio && fechaEvaluar <= reg.fin) {
var etiqueta = document.createElement("span");
var claseTipo = reg.tipo === "Vacacion" ? "tipo-Vacacion" : (reg.tipo === "Permiso" ? "tipo-Permiso" : "tipo-Baja");
etiqueta.className = "etiqueta-ausencia " + claseTipo;
etiqueta.style.backgroundColor = reg.color;
etiqueta.textContent = reg.nombre;
divDia.appendChild(etiqueta);
}
}
}
gridMes.appendChild(divDia);
}
cardMes.appendChild(gridMes);
contenedorCalendario.appendChild(cardMes);
}
}
function renderizarFeriados() {
    var tbody = document.getElementById("tablaFeriados");
    var esAdmin = (usuarioActual && usuarioActual.rol === "ADMIN");
    tbody.innerHTML = "";
    feriados.sort(function (a, b) { return a.fecha.localeCompare(b.fecha); });
    for (var i = 0; i < feriados.length; i++) {
        var fer = feriados[i];
        var tr = document.createElement("tr");
        var tdFecha = document.createElement("td");
        tdFecha.innerHTML = "" + fer.fecha + "";
        var tdDesc = document.createElement("td");
        tdDesc.textContent = "\uD83D\uDEA9 " + fer.descripcion;
        var tdCat = document.createElement("td");
        var spanBadge = document.createElement("span");
        spanBadge.className = "badge-feriado cat-" + fer.categoria;
        spanBadge.textContent = fer.categoria;
        tdCat.appendChild(spanBadge);
        tr.appendChild(tdFecha);
        tr.appendChild(tdDesc);
        tr.appendChild(tdCat);
        if (esAdmin) {
        var tdAccion = document.createElement("td");
        var btnDel = document.createElement("button");
        btnDel.type = "button";
        btnDel.className = "btn btn-rojo btn-del-fer";
        btnDel.setAttribute("data-index", i);
        btnDel.textContent = "Eliminar";
        tdAccion.appendChild(btnDel);
        tr.appendChild(tdAccion);
        }
        tbody.appendChild(tr);
    }
}
function agregarFeriado() {
    var fecha = document.getElementById("fechaFeriado").value;
    var descripcion = document.getElementById("descFeriado").value.trim();
    var categoria = document.getElementById("catFeriado").value;
    if (!fecha || !descripcion) {
    alert("Ingresa la fecha y descripcion del feriado.");
    return;
    }
    feriados.push({ fecha: fecha, descripcion: descripcion, categoria: categoria });
    recalcularTodosLosRegistros();
    guardarEnNube();
    document.getElementById("fechaFeriado").value = "";
    document.getElementById("descFeriado").value = "";
    recalcularFechaFin();
    renderizarTodo();
}

// FILTRO CENTRALIZADO (Area, Texto y Rango de Fechas)
    function obtenerRegistrosFiltrados() {
        var esAdmin = (usuarioActual && usuarioActual.rol === "ADMIN");
        var areaFiltro = esAdmin ? document.getElementById("filtroArea").value : usuarioActual.area;
        var textoFiltro = document.getElementById("filtroEmpleado").value.toLowerCase();
        var elDesde = document.getElementById("filtroDesde");
        var elHasta = document.getElementById("filtroHasta");
        var desde = elDesde ? elDesde.value : "";
        var hasta = elHasta ? elHasta.value : "";

        return registros.filter(function (reg) {
            // 1. Filtro de Area
            if (areaFiltro && reg.area.toLowerCase() !== areaFiltro.toLowerCase()) return false;

            // 2. Filtro de Texto (Item, Nombre o Tipo)
            if (textoFiltro) {
                var coincideItem = (reg.item || "").toLowerCase().indexOf(textoFiltro) !== -1;
                var coincideNombre = reg.nombre.toLowerCase().indexOf(textoFiltro) !== -1;
                var coincideTipo = reg.tipo.toLowerCase().indexOf(textoFiltro) !== -1;
                if (!coincideItem && !coincideNombre && !coincideTipo) return false;
            }

            // 3. Filtro por Rango de Fechas (Incluye ausencias que crucen el periodo)
            if (desde && reg.fin < desde) return false;
            if (hasta && reg.inicio > hasta) return false;

            return true;
        });
    }

 function renderizarTabla() {
    var cuerpoTabla = document.getElementById("cuerpoTabla");
    var filtrados = obtenerRegistrosFiltrados();
    cuerpoTabla.innerHTML = "";

    for (var i = 0; i < filtrados.length; i++) {
        var reg = filtrados[i];
        var indiceReal = registros.indexOf(reg);

        var fila = document.createElement("tr");

        var tdItem = document.createElement("td");
        tdItem.innerHTML = "<strong>" + (reg.item || "-") + "</strong>";

        var tdEmp = document.createElement("td");
        var bolita = document.createElement("span");
        bolita.className = "muestra-color";
        bolita.style.backgroundColor = reg.color;
        var nombreNegrita = document.createElement("strong");
        nombreNegrita.textContent = reg.nombre;
        tdEmp.appendChild(bolita);
        tdEmp.appendChild(nombreNegrita);

        var tdCargoArea = document.createElement("td");
        tdCargoArea.innerHTML = "<strong>" + (reg.area || "General") + "</strong><br><small>" + (reg.cargo || "-") + "</small>";

        var tdTipo = document.createElement("td");
        var badgeMotivo = document.createElement("span");
        var claseMotivo = reg.tipo === "Vacacion" ? "motivo-Vacacion" : (reg.tipo === "Permiso" ? "motivo-Permiso" : "motivo-Baja");
        badgeMotivo.className = "badge-motivo " + claseMotivo;
        badgeMotivo.textContent = obtenerTextoMotivoConIcono(reg.tipo);
        tdTipo.appendChild(badgeMotivo);

        var tdInicio = document.createElement("td");
        tdInicio.textContent = reg.inicio;

        var tdFin = document.createElement("td");
        tdFin.textContent = reg.fin;

        var tdDias = document.createElement("td");
        tdDias.innerHTML = "<strong>" + reg.diasHabiles + "</strong>";

        var tdAcciones = document.createElement("td");
        var btnEditar = document.createElement("button");
        btnEditar.type = "button";
        btnEditar.className = "btn btn-azul btn-edit-reg";
        btnEditar.setAttribute("data-index", indiceReal);
        btnEditar.textContent = "Editar";
        btnEditar.style.marginRight = "4px";

        var btnEliminar = document.createElement("button");
        btnEliminar.type = "button";
        btnEliminar.className = "btn btn-rojo btn-del-reg";
        btnEliminar.setAttribute("data-index", indiceReal);
        btnEliminar.textContent = "Eliminar";

        tdAcciones.appendChild(btnEditar);
        tdAcciones.appendChild(btnEliminar);

        fila.appendChild(tdItem);
        fila.appendChild(tdEmp);
        fila.appendChild(tdCargoArea);
        fila.appendChild(tdTipo);
        fila.appendChild(tdInicio);
        fila.appendChild(tdFin);
        fila.appendChild(tdDias);
        fila.appendChild(tdAcciones);

        cuerpoTabla.appendChild(fila);
    }
}


function guardarRegistro() {
var itemInput = document.getElementById("itemEmpleado").value.trim();
var nombreInput = document.getElementById("nombreEmpleado").value.trim();
var cargoInput = document.getElementById("cargoEmpleado").value.trim();
var areaInput = document.getElementById("areaEmpleado").value.trim();
var tipo = document.getElementById("tipoAusencia").value;
var inicio = document.getElementById("fechaInicio").value;
var diasHabiles = parseInt(document.getElementById("diasSolicitados").value, 10);
var fin = document.getElementById("fechaFin").value;
var colorSeleccionado = document.getElementById("colorEmpleado").value;
if (!itemInput || !nombreInput) {
alert("Ingresa un Codigo (Item) valido que pertenezca a tu area en la nomina.");
return;
}
if (!inicio || !fin || isNaN(diasHabiles) || diasHabiles < 1) {
alert("Por favor completa la fecha de inicio y los dias habiles.");
return;
}
var conflicto = buscarSolapamiento(itemInput, nombreInput, inicio, fin, indiceEdicion);
if (conflicto) {
alert(
"CONFLICTO DE FECHAS: El empleado [" + conflicto.item + "] " + conflicto.nombre +
" ya tiene registrado '" + conflicto.tipo +
"' desde el " + conflicto.inicio + " hasta el " + conflicto.fin +
".\n\nNo se pueden solapar dos ausencias en las mismas fechas."
);
return;
}
var claveItem = itemInput.toLowerCase();
coloresEmpleado[claveItem] = colorSeleccionado;
for (var n = 0; n < nominaEmpleados.length; n++) {
if (nominaEmpleados[n].item.toLowerCase() === claveItem) {
nominaEmpleados[n].color = colorSeleccionado;
break;
}
}
for (var i = 0; i < registros.length; i++) {
if ((registros[i].item || "").toLowerCase() === claveItem) {
registros[i].color = colorSeleccionado;
}
}
var nuevoObjeto = {
id: indiceEdicion === -1 ? String(Date.now()) : registros[indiceEdicion].id,
item: itemInput,
nombre: nombreInput,
cargo: cargoInput,
area: areaInput,
tipo: tipo,
inicio: inicio,
fin: fin,
color: colorSeleccionado,
diasHabiles: diasHabiles
};
if (indiceEdicion === -1) {
registros.push(nuevoObjeto);
indiceColor = (indiceColor + 1) % paletaColores.length;
} else {
registros[indiceEdicion] = nuevoObjeto;
indiceEdicion = -1;
restaurarBotonFormulario();
}
guardarEnNube();
actualizarListaEmpleadosUI();
limpiarFormulario();
renderizarTodo();
}
function cargarEdicion(indice) {
var reg = registros[indice];
document.getElementById("itemEmpleado").value = reg.item || "";
document.getElementById("nombreEmpleado").value = reg.nombre;
document.getElementById("cargoEmpleado").value = reg.cargo || "";
document.getElementById("areaEmpleado").value = reg.area || "";
document.getElementById("tipoAusencia").value = reg.tipo;
document.getElementById("fechaInicio").value = reg.inicio;
document.getElementById("diasSolicitados").value = reg.diasHabiles;
document.getElementById("fechaFin").value = reg.fin;
document.getElementById("colorEmpleado").value = reg.color;
indiceEdicion = indice;
var btnPrincipal = document.getElementById("btnPrincipal");
btnPrincipal.innerText = "Guardar Cambios";
btnPrincipal.className = "btn btn-naranja";
document.getElementById("btnCancelar").style.display = "inline-block";
window.scrollTo({ top: 0, behavior: "smooth" });
}
function cancelarEdicion() {
indiceEdicion = -1;
restaurarBotonFormulario();
limpiarFormulario();
}
function restaurarBotonFormulario() {
var btnPrincipal = document.getElementById("btnPrincipal");
btnPrincipal.innerText = "Registrar Ausencia";
btnPrincipal.className = "btn btn-verde";
document.getElementById("btnCancelar").style.display = "none";
}
function limpiarFormulario() {
document.getElementById("itemEmpleado").value = "";
document.getElementById("nombreEmpleado").value = "";
document.getElementById("cargoEmpleado").value = "";
document.getElementById("areaEmpleado").value = "";
document.getElementById("fechaInicio").value = "";
document.getElementById("diasSolicitados").value = "1";
document.getElementById("fechaFin").value = "";
document.getElementById("colorEmpleado").value = paletaColores[indiceColor];
}

function exportarExcel() {
    var filtrados = obtenerRegistrosFiltrados();

    if (filtrados.length === 0) {
        alert("No hay registros visibles para exportar.");
        return;
    }

    var csv = "\uFEFFItem;Empleado;Cargo;Area;Motivo;Fecha Inicio;Fecha Fin;Dias Habiles\n";
    for (var i = 0; i < filtrados.length; i++) {
        var reg = filtrados[i];
        csv += (reg.item || "-") + ";" + reg.nombre + ";" + (reg.cargo || "-") + ";" + (reg.area || "General") + ";" + reg.tipo + ";" + reg.inicio + ";" + reg.fin + ";" + reg.diasHabiles + "\n";
    }

    var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = "Reporte_Vacaciones_" + formatearFechaISO(new Date()) + ".csv";
    enlace.click();
    URL.revokeObjectURL(url);
}

document.getElementById("fechaInicio").addEventListener("change", recalcularFechaFin);
document.getElementById("diasSolicitados").addEventListener("input", recalcularFechaFin);
document.getElementById("diasSolicitados").addEventListener("change", recalcularFechaFin);
document.getElementById("btnPrincipal").addEventListener("click", guardarRegistro);
document.getElementById("btnCancelar").addEventListener("click", cancelarEdicion);
document.getElementById("btnAgregarFeriado").addEventListener("click", agregarFeriado);
document.getElementById("filtroEmpleado").addEventListener("keyup", renderizarTabla);
document.getElementById("filtroArea").addEventListener("change", function () {
renderizarTabla();
renderizarCalendario();
});
document.getElementById("btnExportar").addEventListener("click", exportarExcel);
document.getElementById("btnMesAnt").addEventListener("click", function () {
fechaActual.setMonth(fechaActual.getMonth() - 1);
renderizarCalendario();
});
document.getElementById("btnMesSig").addEventListener("click", function () {
fechaActual.setMonth(fechaActual.getMonth() + 1);
renderizarCalendario();
});
document.getElementById("tablaFeriados").addEventListener("click", function (e) {
if (e.target.classList.contains("btn-del-fer")) {
var idx = parseInt(e.target.getAttribute("data-index"), 10);
feriados.splice(idx, 1);
recalcularTodosLosRegistros();
guardarEnNube();
recalcularFechaFin();
renderizarTodo();
}
});
document.getElementById("cuerpoTabla").addEventListener("click", function (e) {
if (e.target.classList.contains("btn-edit-reg")) {
cargarEdicion(parseInt(e.target.getAttribute("data-index"), 10));
}
if (e.target.classList.contains("btn-del-reg")) {
var idxDel = parseInt(e.target.getAttribute("data-index"), 10);
if (confirm("Seguro que deseas eliminar este registro?")) {
if (indiceEdicion === idxDel) cancelarEdicion();
registros.splice(idxDel, 1);
guardarEnNube();
actualizarListaEmpleadosUI();
renderizarTodo();
}
}
});
cargarDesdeNube(false);

// 6. GENERAR REPORTE PDF EJECUTIVO COMPACTO
 function generarReportePDF() {
    var filtrados = obtenerRegistrosFiltrados();

    if (filtrados.length === 0) {
        alert("No hay registros visibles con los filtros actuales para generar el reporte PDF.");
        return;
    }

    var esAdmin = (usuarioActual && usuarioActual.rol === "ADMIN");
    var areaFiltro = esAdmin ? document.getElementById("filtroArea").value : usuarioActual.area;
    var tituloArea = areaFiltro ? "Área: " + areaFiltro : "Todas las Áreas";

    var desdeVal = document.getElementById("filtroDesde") ? document.getElementById("filtroDesde").value : "";
    var hastaVal = document.getElementById("filtroHasta") ? document.getElementById("filtroHasta").value : "";
    var textoPeriodo = "Periodo: Histórico Completo";
    if (desdeVal && hastaVal) textoPeriodo = "Periodo: Del " + desdeVal + " al " + hastaVal;
    else if (desdeVal) textoPeriodo = "Periodo: Desde el " + desdeVal;
    else if (hastaVal) textoPeriodo = "Periodo: Hasta el " + hastaVal;

    var logoSrc = document.getElementById("logoCorporativo").src;
    var fechaEmision = new Date().toLocaleDateString("es-BO", {
        year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
    });

    var totalDias = 0;
    var filasHTML = "";

    for (var i = 0; i < filtrados.length; i++) {
        var reg = filtrados[i];
        totalDias += (parseInt(reg.diasHabiles, 10) || 0);
        var badgeColor = reg.tipo === "Vacacion" ? "background:#dbeafe;color:#1e40af;" :
                         (reg.tipo === "Permiso" ? "background:#fef3c7;color:#92400e;" : "background:#fee2e2;color:#991b1b;");

        filasHTML +=
            "<tr>" +
            "<td class='col-center'><strong>" + (reg.item || "-") + "</strong></td>" +
            "<td><strong>" + reg.nombre + "</strong></td>" +
            "<td>" + (reg.cargo || "-") + "</td>" +
            "<td>" + (reg.area || "General") + "</td>" +
            "<td class='col-center'><span class='badge' style='" + badgeColor + "'>" + reg.tipo + "</span></td>" +
            "<td class='col-fecha'>" + reg.inicio + "</td>" +
            "<td class='col-fecha'>" + reg.fin + "</td>" +
            "<td class='col-center'><strong>" + reg.diasHabiles + "</strong></td>" +
            "</tr>";
    }

    var ventanaPDF = window.open("", "_blank", "width=950,height=700");
    if (!ventanaPDF) {
        alert("El navegador bloqueó la ventana emergente del reporte. Permite las ventanas emergentes para este sitio.");
        return;
    }

    var htmlReporte =
        "<!DOCTYPE html><html lang='es'><head><meta charset='UTF-8'>" +
        "<title>Reporte de Ausencias y Vacaciones</title>" +
        "<style>" +
        "* { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }" +
        "@page { size: letter portrait; margin: 12mm; }" +
        "body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; margin: 0; font-size: 11px; }" +
        ".encabezado { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #1b2a4a; padding-bottom: 10px; margin-bottom: 12px; }" +
        ".encabezado img { max-height: 44px; }" +
        ".titulo-doc { text-align: right; }" +
        ".titulo-doc h1 { margin: 0; font-size: 15px; color: #1b2a4a; letter-spacing: 0.5px; }" +
        ".titulo-doc p { margin: 2px 0 0; font-size: 10px; color: #64748b; }" +
        ".resumen { background: #f1f5f9; padding: 7px 12px; border-left: 3px solid #1b2a4a; margin-bottom: 12px; font-size: 10.5px; display: flex; justify-content: space-between; }" +
        "table { width: 100%; border-collapse: collapse; font-size: 9.5px; }" +
        "th { background-color: #1b2a4a; color: #ffffff; text-align: left; padding: 6px; font-weight: 600; border: 1px solid #1b2a4a; text-transform: uppercase; font-size: 8.5px; }" +
        "td { border: 1px solid #cbd5e1; padding: 5px 6px; vertical-align: middle; }" +
        "tr:nth-child(even) { background-color: #f8fafc; }" +
        ".col-fecha { white-space: nowrap; text-align: center; font-family: Consolas, monospace; font-size: 9.5px; }" +
        ".col-center { text-align: center; }" +
        ".badge { padding: 2px 6px; border-radius: 3px; font-size: 8.5px; font-weight: bold; white-space: nowrap; }" +
        ".pie { margin-top: 45px; display: flex; justify-content: space-around; text-align: center; font-size: 10px; page-break-inside: avoid; }" +
        ".firma { border-top: 1px solid #475569; width: 200px; padding-top: 5px; }" +
        "</style></head><body>" +
        "<div class='encabezado'>" +
        "<img src='" + logoSrc + "' alt='Logo'>" +
        "<div class='titulo-doc'>" +
        "<h1>REPORTE DE CONTROL DE AUSENCIAS</h1>" +
        "<p>" + tituloArea + " | " + textoPeriodo + "</p>" +
        "<p>Emitido por: <strong>" + usuarioActual.nombre + "</strong> | Fecha: " + fechaEmision + "</p>" +
        "</div></div>" +
        "<div class='resumen'>" +
        "<span><strong>Total de registros:</strong> " + filtrados.length + "</span>" +
        "<span><strong>Total días hábiles acumulados:</strong> " + totalDias + " días</span>" +
        "</div>" +
        "<table><thead><tr>" +
        "<th class='col-center'>Item</th><th>Empleado</th><th>Cargo</th><th>Área</th><th class='col-center'>Motivo</th><th class='col-center'>Inicio</th><th class='col-center'>Fin</th><th class='col-center'>Días</th>" +
        "</tr></thead><tbody>" + filasHTML + "</tbody></table>" +
        "<div class='pie'>" +
        "<div class='firma'>Elaborado por<br><strong>" + usuarioActual.nombre + "</strong></div>" +
        "<div class='firma'>Visto Bueno<br><strong>Recursos Humanos / Jefatura</strong></div>" +
        "</div>" +
        "<script>window.onload = function() { window.print(); };</script>" +
        "</body></html>";

    ventanaPDF.document.open();
    ventanaPDF.document.write(htmlReporte);
    ventanaPDF.document.close();
}

    var btnPDF = document.getElementById("btnReportePDF");
    if (btnPDF) {
        btnPDF.addEventListener("click", generarReportePDF);
    }

     // Eventos para el filtro de fechas
    var inputDesde = document.getElementById("filtroDesde");
    var inputHasta = document.getElementById("filtroHasta");
    var btnLimpiarFechas = document.getElementById("btnLimpiarFechas");

    if (inputDesde) inputDesde.addEventListener("change", renderizarTabla);
    if (inputHasta) inputHasta.addEventListener("change", renderizarTabla);
    if (btnLimpiarFechas) {
        btnLimpiarFechas.addEventListener("click", function () {
            if (inputDesde) inputDesde.value = "";
            if (inputHasta) inputHasta.value = "";
            renderizarTabla();
        });
    }
});
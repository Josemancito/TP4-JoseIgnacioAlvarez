const WS_URL = "wss://gamehubmanager.azurewebsites.net/ws";
const GAME_NAME = "Recolector Giroscopico UCP";
const STORAGE_KEY = "eventosRecolectorGiroscopicoUCP";

const zonaJuego = document.getElementById("zonaJuego");
const jugador = document.getElementById("jugador");
const mensajeJuego = document.getElementById("mensajeJuego");
const nombreJugador = document.getElementById("nombreJugador");
const modoControl = document.getElementById("modoControl");
const btnPermisoGiro = document.getElementById("btnPermisoGiro");
const btnIniciar = document.getElementById("btnIniciar");
const btnReiniciarEventos = document.getElementById("btnReiniciarEventos");
const btnInstalar = document.getElementById("btnInstalar");
const estadoWebSocket = document.getElementById("estadoWebSocket");
const estadoOnline = document.getElementById("estadoOnline");
const puntajeTexto = document.getElementById("puntaje");
const tiempoTexto = document.getElementById("tiempo");
const perdidosTexto = document.getElementById("perdidos");
const valorGammaTexto = document.getElementById("valorGamma");
const tablaEventos = document.getElementById("tablaEventos");
const listaRanking = document.getElementById("listaRanking");
const panelEmulador = document.getElementById("panelEmulador");
const sliderGamma = document.getElementById("sliderGamma");
const btnCentrarEmulador = document.getElementById("btnCentrarEmulador");

const eventosIniciales = {
    partidas_iniciadas: 0,
    partidas_finalizadas: 0,
    energias_creadas: 0,
    energias_recolectadas: 0,
    energias_perdidas: 0,
    clicks_totales: 0,
    control_cambiado: 0,
    giroscopio_activado: 0,
    giroscopio_permiso_otorgado: 0,
    giroscopio_movimientos: 0,
    emulador_giroscopio_usado: 0,
    puntaje_acumulado: 0
};

let socket = null;
let instalarEvento = null;
let juegoActivo = false;
let puntaje = 0;
let perdidos = 0;
let tiempo = 40;
let intervaloTiempo = null;
let intervaloCreacion = null;
let ultimoFrame = 0;
let ultimoEnvioGiro = 0;
let jugadorX = 0;
let jugadorVelocidad = 0;
let objetivoMouseX = null;
let gamma = 0;
let teclas = {
    izquierda: false,
    derecha: false
};
let energias = [];

function obtenerJugador() {
    const nombre = nombreJugador.value.trim();
    return nombre.length > 0 ? nombre : "JugadorUCP";
}

function obtenerEventos() {
    const guardado = localStorage.getItem(STORAGE_KEY);

    if (!guardado) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(eventosIniciales));
        return { ...eventosIniciales };
    }

    return {
        ...eventosIniciales,
        ...JSON.parse(guardado)
    };
}

function guardarEventos(eventos) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(eventos));
}

function registrarEvento(nombreEvento, cantidad = 1, valorServidor = null) {
    const eventos = obtenerEventos();

    if (eventos[nombreEvento] === undefined) {
        eventos[nombreEvento] = 0;
    }

    eventos[nombreEvento] += cantidad;
    guardarEventos(eventos);
    mostrarEventos();

    const valor = valorServidor !== null ? valorServidor : eventos[nombreEvento];
    enviarEventoWebSocket(nombreEvento, valor);
}

function mostrarEventos() {
    const eventos = obtenerEventos();
    tablaEventos.innerHTML = "";

    Object.entries(eventos).forEach(([evento, cantidad]) => {
        const fila = document.createElement("tr");
        fila.innerHTML = `<td>${evento}</td><td>${cantidad}</td>`;
        tablaEventos.appendChild(fila);
    });
}

function conectarWebSocket() {
    try {
        socket = new WebSocket(WS_URL);

        socket.addEventListener("open", () => {
            estadoWebSocket.textContent = "Conectado";
            estadoWebSocket.style.color = "#34d399";
            enviarEventoWebSocket("conexion", 1);
        });

        socket.addEventListener("message", (evento) => {
            procesarRanking(evento.data);
        });

        socket.addEventListener("close", () => {
            estadoWebSocket.textContent = "Desconectado";
            estadoWebSocket.style.color = "#fb7185";
            setTimeout(conectarWebSocket, 3500);
        });

        socket.addEventListener("error", () => {
            estadoWebSocket.textContent = "Error de conexión";
            estadoWebSocket.style.color = "#facc15";
        });
    } catch (error) {
        estadoWebSocket.textContent = "No disponible";
        estadoWebSocket.style.color = "#fb7185";
    }
}

function enviarEventoWebSocket(nombreEvento, valor) {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
        return;
    }

    const datos = {
        game: GAME_NAME,
        event: nombreEvento,
        player: obtenerJugador(),
        value: Number(valor)
    };

    socket.send(JSON.stringify(datos));
}

function procesarRanking(datosRecibidos) {
    try {
        let datos = datosRecibidos;

        if (typeof datos === "string") {
            datos = JSON.parse(datos);
        }

        if (typeof datos === "string") {
            datos = JSON.parse(datos);
        }

        if (!Array.isArray(datos)) {
            return;
        }

        listaRanking.innerHTML = "";

        datos
            .sort((a, b) => Number(b.Value) - Number(a.Value))
            .slice(0, 5)
            .forEach((item) => {
                const li = document.createElement("li");
                li.textContent = `${item.Player}: ${item.Value} puntos`;
                listaRanking.appendChild(li);
            });
    } catch (error) {
        console.warn("No se pudo procesar el ranking", error);
    }
}

function actualizarEstadoOnline() {
    if (navigator.onLine) {
        estadoOnline.textContent = "Online";
        estadoOnline.style.color = "#34d399";
    } else {
        estadoOnline.textContent = "Offline";
        estadoOnline.style.color = "#facc15";
    }
}

function registrarServiceWorker() {
    if ("serviceWorker" in navigator) {
        window.addEventListener("load", () => {
            navigator.serviceWorker.register("./service-worker.js")
                .then(() => console.log("Service Worker registrado"))
                .catch((error) => console.warn("Error al registrar Service Worker", error));
        });
    }
}

function prepararInstalacionPWA() {
    window.addEventListener("beforeinstallprompt", (evento) => {
        evento.preventDefault();
        instalarEvento = evento;
        btnInstalar.classList.remove("oculto");
    });

    btnInstalar.addEventListener("click", async () => {
        if (!instalarEvento) return;

        instalarEvento.prompt();
        await instalarEvento.userChoice;
        instalarEvento = null;
        btnInstalar.classList.add("oculto");
    });
}

async function activarGiroscopio() {
    if (!("DeviceOrientationEvent" in window)) {
        alert("Este dispositivo o navegador no informa DeviceOrientationEvent. Probá con el emulador o con un celular compatible.");
        return;
    }

    try {
        if (typeof DeviceOrientationEvent.requestPermission === "function") {
            const permiso = await DeviceOrientationEvent.requestPermission();

            if (permiso !== "granted") {
                alert("No se otorgó permiso para usar el giroscopio.");
                return;
            }

            registrarEvento("giroscopio_permiso_otorgado");
        }

        window.addEventListener("deviceorientation", manejarOrientacion);
        modoControl.value = "gyro";
        actualizarPanelEmulador();
        registrarEvento("giroscopio_activado");
        alert("Giroscopio activado. Incliná el celular hacia los lados para mover la canasta.");
    } catch (error) {
        alert("No se pudo activar el giroscopio. Probá con el emulador del juego o desde DevTools > Sensors.");
    }
}

function manejarOrientacion(evento) {
    if (modoControl.value !== "gyro") return;

    const nuevoGamma = Number(evento.gamma || 0);
    gamma = limitar(nuevoGamma, -45, 45);
    valorGammaTexto.textContent = Math.round(gamma);

    const ahora = Date.now();
    if (juegoActivo && ahora - ultimoEnvioGiro > 900 && Math.abs(gamma) > 5) {
        registrarEvento("giroscopio_movimientos");
        ultimoEnvioGiro = ahora;
    }
}

function actualizarPanelEmulador() {
    panelEmulador.classList.toggle("oculto", modoControl.value !== "emulador");
}

function iniciarPartida() {
    if (juegoActivo) return;

    juegoActivo = true;
    puntaje = 0;
    perdidos = 0;
    tiempo = 40;
    energias.forEach((energia) => energia.elemento.remove());
    energias = [];

    puntajeTexto.textContent = puntaje;
    perdidosTexto.textContent = perdidos;
    tiempoTexto.textContent = tiempo;
    mensajeJuego.classList.add("oculto");

    jugadorX = zonaJuego.clientWidth / 2 - jugador.offsetWidth / 2;
    actualizarJugadorVisual();

    registrarEvento("partidas_iniciadas", 1, puntaje);
    enviarEventoWebSocket("puntaje", puntaje);

    intervaloTiempo = setInterval(() => {
        tiempo--;
        tiempoTexto.textContent = tiempo;

        if (tiempo <= 0) {
            finalizarPartida();
        }
    }, 1000);

    intervaloCreacion = setInterval(crearEnergia, 850);

    requestAnimationFrame(bucleJuego);
}

function finalizarPartida() {
    juegoActivo = false;
    clearInterval(intervaloTiempo);
    clearInterval(intervaloCreacion);

    mensajeJuego.innerHTML = `<h2>Partida finalizada</h2><p>Puntaje obtenido: ${puntaje}. Objetos perdidos: ${perdidos}.</p>`;
    mensajeJuego.classList.remove("oculto");

    registrarEvento("partidas_finalizadas", 1, puntaje);
    registrarEvento("puntaje_acumulado", puntaje, puntaje);
    enviarEventoWebSocket("puntaje", puntaje);
}

function bucleJuego(timestamp) {
    if (!juegoActivo) return;

    const delta = ultimoFrame ? (timestamp - ultimoFrame) / 1000 : 0.016;
    ultimoFrame = timestamp;

    actualizarMovimientoJugador(delta);
    actualizarEnergias(delta);

    requestAnimationFrame(bucleJuego);
}

function actualizarMovimientoJugador(delta) {
    const anchoZona = zonaJuego.clientWidth;
    const anchoJugador = jugador.offsetWidth;
    const velocidadBase = 390;

    if (modoControl.value === "gyro" || modoControl.value === "emulador") {
        const inclinacionNormalizada = limitar(gamma / 35, -1, 1);
        jugadorVelocidad = inclinacionNormalizada * velocidadBase;
        jugadorX += jugadorVelocidad * delta;
    }

    if (modoControl.value === "teclado") {
        jugadorVelocidad = 0;

        if (teclas.izquierda) jugadorVelocidad -= velocidadBase;
        if (teclas.derecha) jugadorVelocidad += velocidadBase;

        jugadorX += jugadorVelocidad * delta;
    }

    if (modoControl.value === "mouse" && objetivoMouseX !== null) {
        const destino = objetivoMouseX - anchoJugador / 2;
        jugadorX += (destino - jugadorX) * 0.18;
    }

    jugadorX = limitar(jugadorX, 0, anchoZona - anchoJugador);
    actualizarJugadorVisual();
}

function actualizarJugadorVisual() {
    jugador.style.left = `${jugadorX}px`;
    jugador.style.transform = "none";
}

function crearEnergia() {
    if (!juegoActivo) return;

    const elemento = document.createElement("div");
    elemento.classList.add("energia");

    const esPeligro = Math.random() < 0.18;
    if (esPeligro) {
        elemento.classList.add("peligro");
    }

    const x = Math.floor(Math.random() * (zonaJuego.clientWidth - 40));
    const energia = {
        elemento,
        x,
        y: -40,
        velocidad: 130 + Math.random() * 105,
        peligro: esPeligro
    };

    elemento.style.left = `${energia.x}px`;
    elemento.style.top = `${energia.y}px`;
    zonaJuego.appendChild(elemento);
    energias.push(energia);

    registrarEvento("energias_creadas", 1, puntaje);
}

function actualizarEnergias(delta) {
    const altoZona = zonaJuego.clientHeight;
    const rectJugador = jugador.getBoundingClientRect();

    for (let i = energias.length - 1; i >= 0; i--) {
        const energia = energias[i];
        energia.y += energia.velocidad * delta;
        energia.elemento.style.top = `${energia.y}px`;

        const rectEnergia = energia.elemento.getBoundingClientRect();

        if (colisionan(rectJugador, rectEnergia)) {
            energia.elemento.remove();
            energias.splice(i, 1);

            if (energia.peligro) {
                puntaje = Math.max(0, puntaje - 2);
                registrarEvento("energias_perdidas", 1, puntaje);
            } else {
                puntaje += 10;
                registrarEvento("energias_recolectadas", 1, puntaje);
            }

            puntajeTexto.textContent = puntaje;
            enviarEventoWebSocket("puntaje", puntaje);
            continue;
        }

        if (energia.y > altoZona + 44) {
            energia.elemento.remove();
            energias.splice(i, 1);
            perdidos++;
            perdidosTexto.textContent = perdidos;
            registrarEvento("energias_perdidas", 1, puntaje);
        }
    }
}

function colisionan(a, b) {
    return !(
        a.right < b.left ||
        a.left > b.right ||
        a.bottom < b.top ||
        a.top > b.bottom
    );
}

function limitar(valor, minimo, maximo) {
    return Math.min(Math.max(valor, minimo), maximo);
}

function configurarControles() {
    btnPermisoGiro.addEventListener("click", activarGiroscopio);
    btnIniciar.addEventListener("click", iniciarPartida);

    btnReiniciarEventos.addEventListener("click", () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(eventosIniciales));
        mostrarEventos();
    });

    modoControl.addEventListener("change", () => {
        actualizarPanelEmulador();
        registrarEvento("control_cambiado");
    });

    sliderGamma.addEventListener("input", () => {
        gamma = Number(sliderGamma.value);
        valorGammaTexto.textContent = Math.round(gamma);

        if (juegoActivo) {
            registrarEvento("emulador_giroscopio_usado", 1, puntaje);
        }
    });

    btnCentrarEmulador.addEventListener("click", () => {
        sliderGamma.value = 0;
        gamma = 0;
        valorGammaTexto.textContent = 0;
    });

    document.addEventListener("keydown", (evento) => {
        if (evento.key === "ArrowLeft" || evento.key.toLowerCase() === "a") {
            teclas.izquierda = true;
        }

        if (evento.key === "ArrowRight" || evento.key.toLowerCase() === "d") {
            teclas.derecha = true;
        }
    });

    document.addEventListener("keyup", (evento) => {
        if (evento.key === "ArrowLeft" || evento.key.toLowerCase() === "a") {
            teclas.izquierda = false;
        }

        if (evento.key === "ArrowRight" || evento.key.toLowerCase() === "d") {
            teclas.derecha = false;
        }
    });

    zonaJuego.addEventListener("pointermove", (evento) => {
        const rect = zonaJuego.getBoundingClientRect();
        objetivoMouseX = evento.clientX - rect.left;
    });

    zonaJuego.addEventListener("click", () => {
        if (juegoActivo) {
            registrarEvento("clicks_totales", 1, puntaje);
        }
    });
}

window.addEventListener("online", actualizarEstadoOnline);
window.addEventListener("offline", actualizarEstadoOnline);

actualizarEstadoOnline();
registrarServiceWorker();
prepararInstalacionPWA();
conectarWebSocket();
configurarControles();
actualizarPanelEmulador();
mostrarEventos();

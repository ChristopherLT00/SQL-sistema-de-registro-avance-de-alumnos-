import { useState, useEffect, useMemo, useCallback, useRef, Fragment } from "react";
import { createPortal } from "react-dom";
import {
  Users,
  ClipboardList,
  GraduationCap,
  UserSearch,
  Table2,
  Check,
  KeyRound,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  Search,
  BookOpen,
  Copy,
  Download,
  Pencil,
  X,
  Save,
  LogOut,
  UserPlus,
  Calendar,
  RotateCcw,
  Bell,
  RefreshCw,
  Sun,
  Moon,
  Menu,
  ScrollText,
  History,
  FileSearch,
  UserCog,
  Trash2,
  Paperclip,
  Plus,
  Minus,
  MessageSquare,
  Send,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import {
  fetchAlumnos,
  fetchMaterias,
  fetchInscripciones,
  fetchProgreso,
  registrarAvance,
  registrarAvanceLote,
  updateAlumno,
  createAlumno,
  deleteAlumno,
  createMateria,
  syncInscripciones,
  deleteProgreso,
  syncCanvas,
  fetchNotasMateria,
  fetchBitacora,
  login as apiLogin,
  setToken,
  clearToken,
  isLoggedIn,
  obtenerSesion,
  fetchUsuarios,
  createUsuario,
  updateUsuario,
  deleteUsuario,
  fetchClaveAlumnos,
  guardarClaveAlumnos,
  crearUsuariosAlumnosC,
  obtenerContrasenaUsuario,
  fetchEntregas,
  fetchGrupoCDatos,
  fetchGrupoCAlumnos,
  createGrupoCAlumno,
  updateGrupoCAlumno,
  deleteGrupoCAlumno,
  createGrupoCMateria,
  updateGrupoCMateria,
  deleteGrupoCMateria,
  guardarGrupoCInscripciones,
  ajustarGrupoCPaginas,
  fetchGrupoCComentarios,
  crearGrupoCComentario,
  eliminarGrupoCComentario,
} from "./api";
import {
  generarPDFAvance,
  generarPDFMatriz,
  generarPDFHorario,
  generarPDFBoleta,
  generarPDFBoletas,
  DOCENTES_BOLETA,
  DIRECTORA,
  ESCUELA,
  LEYENDA,
  CICLO_ESCOLAR,
} from "./pdf";
import { generarExcelAvance, generarExcelMatriz } from "./excel";
import {
  DIAS,
  BLOQUES,
  BLOQUES_GRUPO_C,
  HORARIO_DEFAULT,
  HORARIO_GRUPO_C_DEFAULT,
  cargarHorario,
  guardarHorario,
  restaurarHorario,
  cargarHorarioGrupoC,
  guardarHorarioGrupoC,
  restaurarHorarioGrupoC,
  obtenerEstadoActual,
  obtenerMateriaActual,
} from "./horario";

/* ------------------------------------------------------------------ */
/*  Catalogos (definidos en frontend, no en la DB)                     */
/* ------------------------------------------------------------------ */

const HITOS = [
  "1", "2", "3", "4", "Int 1", "Parcial 1",
  "6", "7", "8", "9", "Int 2", "Parcial 2",
  "11", "12", "13", "Int 3", "Final",
];

// Calificacion global minima aprobatoria (escala 0-100; 7.0 equivale a 70)
const MIN_APROBATORIA = 70;

function globalEnRiesgo(calificacion) {
  if (calificacion == null) return false;
  const v = Number(calificacion);
  if (Number.isNaN(v)) return false;
  // admite escala 0-10 (7.0) y 0-100 (70)
  const v100 = v <= 10 ? v * 10 : v;
  return v100 < MIN_APROBATORIA;
}

const VISTAS = [
  { id: "credenciales", nombre: "Credenciales de alumnos", icon: Users },
  { id: "registro", nombre: "Registro semanal", icon: ClipboardList },
  { id: "avance", nombre: "Avance individual", icon: UserSearch },
  { id: "matriz", nombre: "Matriz general", icon: Table2 },
  { id: "boletas", nombre: "Boletas", icon: GraduationCap },
  { id: "grupo-c", nombre: "Grupo C", icon: BookOpen },
  { id: "auditoria", nombre: "Auditoria", icon: ScrollText },
  { id: "usuarios", nombre: "Usuarios", icon: UserCog },
  { id: "horario", nombre: "Horario escolar", icon: Calendar },
];

// Vistas visibles por rol (la autenticacion de verdad es en el backend)
const VISTAS_POR_ROL = {
  admin: ["credenciales", "registro", "avance", "matriz", "boletas", "grupo-c", "auditoria", "usuarios", "horario"],
  direccion: ["avance", "matriz", "boletas", "horario"],
  padre: ["avance", "matriz", "horario"],
  profesor_c: ["grupo-c"],
  alumno_c: ["grupo-c"],
};

const NOMBRES_ROL = {
  admin: "Administrador",
  direccion: "Direccion",
  padre: "Padre",
  profesor_c: "Profesor Grupo C",
  alumno_c: "Alumno Grupo C",
};

// Inicio del ciclo: lunes 7 de septiembre de 2026 (semana 1 de trabajo)
const INICIO_CICLO = new Date(2026, 8, 7);

function semanaActual() {
  const hoy = new Date();
  const aMedianoche = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const dias = Math.floor((aMedianoche - INICIO_CICLO) / 86400000);
  if (dias < 0) return 0;
  return Math.floor(dias / 7) + 1;
}

/* ------------------------------------------------------------------ */
/*  Componentes auxiliares                                             */
/* ------------------------------------------------------------------ */

function StatusChip({ entregado }) {
  if (entregado) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-green-100 dark:bg-green-500/15 px-2.5 py-0.5 text-xs font-medium text-green-700 dark:text-green-300">
        <Check className="h-3 w-3" strokeWidth={2.5} />
        Entregado
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-0.5 text-xs font-medium text-gray-400">
      Pendiente
    </span>
  );
}

function normalizarTexto(texto) {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function nombreMateriaSeguro(nombre) {
  const texto = typeof nombre === "string" ? nombre.trim() : "";
  return texto && !/^\[object \w+\]$/i.test(texto) ? texto : "Materia";
}

function formatearFecha(iso) {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleString("es-MX", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return null;
  }
}

// Card flotante con la evidencia de un registro, en el estilo de la pagina.
// Se portaliza a document.body para no quedar recortada por los contenedores overflow-auto.
function ContenidoEvidencia({ base, nota, fechaEntrega, comentario, sincronizado, tituloEliminar, entrega, entregado, onVerEntrega }) {
  const fechaEntregaTexto = formatearFecha(fechaEntrega);
  const sync = formatearFecha(sincronizado);
  const filas = [
    ["Calificacion", nota != null ? nota : null],
    ["Entrega", fechaEntregaTexto],
    ["Sincronizado", sync],
  ].filter(([, valor]) => valor != null && valor !== "");
  return (
    <div className="space-y-2">
      {base && (
        <p className={`text-xs font-semibold ${tituloEliminar ? "text-red-600 dark:text-red-400" : "text-gray-900 dark:text-gray-100"}`}>{base}</p>
      )}
      {filas.length > 0 && (
        <dl className="space-y-1">
          {filas.map(([etiqueta, valor]) => (
            <div key={etiqueta} className="flex items-baseline justify-between gap-3">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-gray-400">{etiqueta}</dt>
              <dd className="text-right text-xs text-gray-700 dark:text-gray-300">{valor}</dd>
            </div>
          ))}
        </dl>
      )}
      {comentario ? (
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">Comentario</p>
          <p className="mt-1 max-h-32 overflow-y-auto whitespace-pre-line rounded-lg bg-gray-50 dark:bg-gray-950 px-2 py-1.5 text-xs leading-relaxed text-gray-600 dark:text-gray-300">
            {comentario}
          </p>
        </div>
      ) : null}
      {filas.length === 0 && !comentario && (
        <p className="text-xs text-gray-400">Sin evidencia registrada</p>
      )}
      {entregado && entrega && onVerEntrega && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onVerEntrega(entrega);
          }}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-gray-900 dark:bg-blue-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-gray-700 dark:hover:bg-blue-500"
        >
          <Paperclip className="h-3.5 w-3.5" />
          Ver actividad enviada
        </button>
      )}
    </div>
  );
}

function TooltipFlotante({ children, contenido, ancho = 256, delay = 150, className = "block", interactivo = false }) {
  const [abierto, setAbierto] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0, arriba: true });
  const anclaRef = useRef(null);
  const timerRef = useRef(null);
  const timerCierreRef = useRef(null);

  const ocultar = () => {
    clearTimeout(timerRef.current);
    clearTimeout(timerCierreRef.current);
    setAbierto(false);
  };

  // al salir del ancla se cierra con una pequena gracia para poder
  // moverse hasta la card (necesario cuando la card tiene botones)
  const programarCierre = () => {
    clearTimeout(timerCierreRef.current);
    timerCierreRef.current = setTimeout(() => setAbierto(false), 250);
  };

  const cancelarCierre = () => clearTimeout(timerCierreRef.current);

  const mostrar = () => {
    clearTimeout(timerRef.current);
    clearTimeout(timerCierreRef.current);
    timerRef.current = setTimeout(() => {
      const el = anclaRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const w = Math.min(ancho, window.innerWidth - 16);
      const mitad = w / 2;
      const x = Math.min(Math.max(r.left + r.width / 2, mitad + 8), window.innerWidth - mitad - 8);
      // si arriba no cabe la card, se despliega hacia abajo
      const arriba = r.top > 240;
      setPos({ x, y: arriba ? r.top - 8 : r.bottom + 8, arriba, ancho: w });
      setAbierto(true);
    }, delay);
  };

  useEffect(
    () => () => {
      clearTimeout(timerRef.current);
      clearTimeout(timerCierreRef.current);
    },
    []
  );

  // al hacer scroll o redimensionar la card queda desanclada: se cierra
  useEffect(() => {
    if (!abierto) return undefined;
    const cerrar = () => setAbierto(false);
    window.addEventListener("scroll", cerrar, true);
    window.addEventListener("resize", cerrar);
    return () => {
      window.removeEventListener("scroll", cerrar, true);
      window.removeEventListener("resize", cerrar);
    };
  }, [abierto]);

  return (
    <>
      <span
        ref={anclaRef}
        className={className}
        onMouseEnter={mostrar}
        onMouseLeave={interactivo ? programarCierre : ocultar}
        onFocus={mostrar}
        onBlur={ocultar}
      >
        {children}
      </span>
      {abierto &&
        createPortal(
          <div
            className={`${interactivo ? "pointer-events-auto" : "pointer-events-none"} fixed z-[999]`}
            style={{
              left: pos.x,
              top: pos.y,
              transform: pos.arriba ? "translate(-50%, -100%)" : "translate(-50%, 0)",
            }}
            onMouseEnter={interactivo ? cancelarCierre : undefined}
            onMouseLeave={interactivo ? programarCierre : undefined}
          >
            <div
              className="max-h-[70vh] overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-3 shadow-xl ring-1 ring-black/5 dark:ring-white/10"
              style={{ width: pos.ancho }}
            >
              {contenido}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

function Indicador({ entregado, onClick, nota, fechaEntrega, comentario, sincronizado, entrega, onVerEntrega }) {
  const [hover, setHover] = useState(false);
  const evidencia = { nota, fechaEntrega, comentario, sincronizado, entrega, entregado, onVerEntrega };
  const base = entregado ? "Hito entregado" : "Hito pendiente";

  if (entregado && onClick) {
    return (
      <TooltipFlotante
        interactivo
        contenido={<ContenidoEvidencia base="Eliminar registro" tituloEliminar {...evidencia} />}
      >
        <button
          type="button"
          onClick={onClick}
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          className="mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 transition-colors lg:h-5 lg:w-5 hover:bg-red-500 cursor-pointer"
        >
          {hover ? (
            <X className="h-3 w-3 text-white" strokeWidth={3} />
          ) : (
            <Check className="h-3 w-3 text-white" strokeWidth={3} />
          )}
        </button>
      </TooltipFlotante>
    );
  }
  if (entregado) {
    return (
      <TooltipFlotante interactivo contenido={<ContenidoEvidencia base={base} {...evidencia} />}>
        <div className="mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-blue-600">
          <Check className="h-3 w-3 text-white" strokeWidth={3} />
        </div>
      </TooltipFlotante>
    );
  }
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        className="mx-auto flex h-6 w-6 items-center justify-center rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 transition-colors hover:border-blue-600 hover:bg-blue-600 cursor-pointer"
        title="Registrar hito"
      >
        {hover && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
      </button>
    );
  }
  return (
    <TooltipFlotante contenido={<ContenidoEvidencia base={base} {...evidencia} />}>
      <div className="mx-auto h-6 w-6 rounded-full border border-gray-200 lg:h-5 lg:w-5 dark:border-gray-700" />
    </TooltipFlotante>
  );
}

function LoadingScreen() {
  return (
    <div className="flex h-64 w-full flex-col items-center justify-center gap-3 text-gray-400">
      <Loader2 className="h-6 w-6 animate-spin" />
      <p className="text-sm">Cargando datos academicos...</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Modal: vista previa de la actividad enviada (archivos de Canvas)   */
/*  Nada se guarda en el servidor: el visor y la descarga van           */
/*  directo del CDN de Canvas al navegador.                             */
/* ------------------------------------------------------------------ */

function formatearTamano(bytes) {
  if (bytes == null) return null;
  const n = Number(bytes);
  if (Number.isNaN(n)) return null;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function TarjetaResumenEntrega({ resumen }) {
  const textos = {
    examen_canvas: {
      titulo: "Examen en línea en Canvas",
      detalle:
        "Este hito se contestó dentro de la plataforma, por lo que no lleva archivos adjuntos. Las respuestas y el resultado quedan registrados en Canvas.",
    },
    texto: {
      titulo: "Entrega de texto",
      detalle: "El alumno contestó escribiendo directamente en Canvas, sin adjuntar archivos.",
    },
    enlace: {
      titulo: "Entrega con enlace",
      detalle: "El alumno entregó un enlace dentro de Canvas.",
    },
    canvas: {
      titulo: "Entregado en Canvas",
      detalle: "La actividad fue marcada como entregada en la plataforma, sin archivos adjuntos.",
    },
  };
  const info = textos[resumen.tipo] || textos.canvas;
  const filas = [
    resumen.actividad ? ["Actividad", resumen.actividad] : null,
    resumen.entregado ? ["Entregado", formatearFecha(resumen.entregado)] : null,
    resumen.duracion_min ? ["Duración", `${resumen.duracion_min} min`] : null,
    resumen.calificacion != null ? ["Calificación", resumen.calificacion] : null,
  ].filter(Boolean);

  return (
    <div className="max-w-md space-y-3">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 dark:bg-blue-500/10">
        <FileSearch className="h-6 w-6 text-blue-600 dark:text-blue-400" />
      </div>
      <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{info.titulo}</p>
      <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400">{info.detalle}</p>
      {filas.length > 0 && (
        <dl className="mx-auto w-full max-w-sm space-y-1 rounded-xl bg-gray-50 dark:bg-gray-950 px-4 py-3 text-left">
          {filas.map(([etiqueta, valor]) => (
            <div key={etiqueta} className="flex items-baseline justify-between gap-3">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-gray-400">{etiqueta}</dt>
              <dd className="text-right text-xs text-gray-700 dark:text-gray-300">{valor}</dd>
            </div>
          ))}
        </dl>
      )}
      {resumen.tipo === "texto" && resumen.texto ? (
        <p className="max-h-48 overflow-y-auto whitespace-pre-line rounded-xl bg-gray-50 dark:bg-gray-950 px-4 py-3 text-left text-xs leading-relaxed text-gray-600 dark:text-gray-300">
          {resumen.texto}
        </p>
      ) : null}
      {resumen.tipo === "enlace" && resumen.url ? (
        <a
          href={resumen.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-full bg-gray-900 dark:bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-gray-700 dark:hover:bg-blue-500"
        >
          Abrir enlace entregado
        </a>
      ) : null}
    </div>
  );
}

function ModalVistaPrevia({ entrega, onCerrar }) {
  const { idAlumno, idMateria, hito, titulo } = entrega;
  const [estado, setEstado] = useState({
    cargando: true,
    archivos: [],
    resumen: null,
    error: null,
    motivo: null,
  });
  const [sel, setSel] = useState(0);
  const [cargandoVista, setCargandoVista] = useState(true);
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    let cancelado = false;
    setEstado({ cargando: true, archivos: [], resumen: null, error: null, motivo: null });
    setSel(0);
    setCargandoVista(true);
    fetchEntregas({ idAlumno, idMateria, hito })
      .then((d) => {
        if (!cancelado) {
          setEstado({
            cargando: false,
            archivos: d.archivos || [],
            resumen: d.entrega || null,
            motivo: d.motivo || null,
            error: null,
          });
        }
      })
      .catch((err) => {
        if (!cancelado) {
          setEstado({ cargando: false, archivos: [], resumen: null, error: err.message, motivo: null });
        }
      });
    return () => {
      cancelado = true;
    };
  }, [idAlumno, idMateria, hito, recarga]);

  useEffect(() => {
    const esc = (e) => {
      if (e.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onCerrar]);

  const archivo = estado.archivos[sel] || null;
  const tamano = formatearTamano(archivo?.tamano);

  const contenidoVista = () => {
    if (!archivo) return null;
    if (archivo.vistaUrl) {
      return (
        <div className="relative h-full w-full bg-gray-100 dark:bg-gray-800">
          {cargandoVista && (
            <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 text-sm text-gray-500 dark:text-gray-400">
              <Loader2 className="h-4 w-4 animate-spin" /> Abriendo documento...
            </div>
          )}
          <iframe
            key={`${archivo.vistaUrl}-${recarga}`}
            title={archivo.nombre}
            src={archivo.vistaUrl}
            onLoad={() => setCargandoVista(false)}
            className="h-full w-full border-0"
            allow="fullscreen"
          />
        </div>
      );
    }
    if (archivo.tipo?.startsWith("video/") || archivo.tipo?.startsWith("audio/")) {
      const Etiqueta = archivo.tipo.startsWith("video/") ? "video" : "audio";
      return (
        <div className="flex h-full w-full items-center justify-center bg-gray-950 p-4">
          <Etiqueta src={archivo.descargaUrl} controls className="max-h-full max-w-full" />
        </div>
      );
    }
    if (archivo.tipo?.startsWith("image/")) {
      return (
        <div className="flex h-full w-full items-center justify-center overflow-auto bg-gray-100 dark:bg-gray-800 p-4">
          <img src={archivo.descargaUrl} alt={archivo.nombre} className="max-h-full max-w-full object-contain" />
        </div>
      );
    }
    // tipo sin visor nativo: ficha + descarga
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gray-100 dark:bg-gray-800">
          <Paperclip className="h-7 w-7 text-gray-400" />
        </div>
        <div>
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{archivo.nombre}</p>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {archivo.tipo} {tamano ? `· ${tamano}` : ""}
          </p>
        </div>
        <p className="max-w-md text-xs text-gray-400">
          Este tipo de archivo no se puede mostrar en pantalla. Si necesitas verlo, descárgalo y
          ábrelo en tu computadora.
        </p>
        <a
          href={archivo.descargaUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-full bg-gray-900 dark:bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-gray-700 dark:hover:bg-blue-500"
        >
          <Download className="h-4 w-4" />
          Descargar archivo
        </a>
      </div>
    );
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/60 p-4"
      onMouseDown={onCerrar}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="flex h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white dark:bg-gray-900 shadow-2xl lg:h-[85vh]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 dark:border-gray-800 px-4 py-4 sm:gap-4 sm:px-5">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
              <Paperclip className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
              Actividad enviada
            </p>
            <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">{titulo}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {archivo?.vistaUrl && (
              <button
                type="button"
                onClick={() => {
                  setCargandoVista(true);
                  setRecarga((r) => r + 1);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 dark:border-gray-700 px-2.5 py-2 text-xs font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 sm:px-3 sm:py-1.5"
                title="Pide a Canvas una sesión de visualización nueva y vuelve a abrir el documento"
                aria-label="Recargar vista"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Recargar vista</span>
              </button>
            )}
            {archivo?.descargaUrl && (
              <a
                href={archivo.descargaUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 dark:border-gray-700 px-2.5 py-2 text-xs font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 sm:px-3 sm:py-1.5"
                aria-label="Descargar archivo"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Descargar</span>
              </a>
            )}
            <button
              type="button"
              onClick={onCerrar}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-700 dark:hover:text-gray-200"
              aria-label="Cerrar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {estado.archivos.length > 1 && (
          <div className="flex flex-wrap gap-2 border-b border-gray-100 dark:border-gray-800 px-4 py-2.5 sm:px-5">
            {estado.archivos.map((a, i) => (
              <button
                key={`${a.nombre}-${i}`}
                type="button"
                onClick={() => {
                  setSel(i);
                  setCargandoVista(true);
                }}
                className={`max-w-xs truncate rounded-full px-3 py-1.5 text-xs font-medium ${
                  i === sel
                    ? "bg-gray-900 dark:bg-blue-600 text-white"
                    : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
                }`}
                title={a.nombre}
              >
                {a.nombre}
              </button>
            ))}
          </div>
        )}

        <div className="min-h-0 flex-1">
          {estado.cargando ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-gray-500 dark:text-gray-400">
              <Loader2 className="h-6 w-6 animate-spin" />
              <p className="text-sm">Consultando la entrega en Canvas...</p>
              <p className="text-xs text-gray-400">Puede tardar unos segundos la primera vez</p>
            </div>
          ) : estado.error ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="text-sm font-medium text-red-600 dark:text-red-400">No se pudo cargar la entrega</p>
              <p className="max-w-md text-xs text-gray-500 dark:text-gray-400">{estado.error}</p>
              <button
                type="button"
                onClick={onCerrar}
                className="rounded-full bg-gray-900 dark:bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-gray-700 dark:hover:bg-blue-500"
              >
                Cerrar
              </button>
            </div>
          ) : estado.archivos.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
              {estado.resumen ? (
                <TarjetaResumenEntrega resumen={estado.resumen} />
              ) : (
                <>
                  <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Esta actividad no tiene archivos adjuntos
                  </p>
                  {estado.motivo && <p className="text-xs text-gray-400">{estado.motivo}</p>}
                </>
              )}
            </div>
          ) : (
            contenidoVista()
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

function Toast({ mensaje, onclose }) {
  const [animState, setAnimState] = useState("entering");

  useEffect(() => {
    if (!mensaje) {
      setAnimState("entering");
      return;
    }
    setAnimState("entering");
    const t1 = setTimeout(() => setAnimState("visible"), 400);
    return () => clearTimeout(t1);
  }, [mensaje]);

  const handleClose = () => {
    setAnimState("exiting");
    setTimeout(onclose, 300);
  };

  useEffect(() => {
    if (!mensaje || animState !== "visible") return;
    const t = setTimeout(handleClose, 3500);
    return () => clearTimeout(t);
  }, [mensaje, animState]);

  if (!mensaje && animState !== "exiting") return null;

  return (
    <div className={`fixed right-3 top-3 z-50 sm:right-6 sm:top-6 ${animState === "entering" ? "toast-enter" : animState === "exiting" ? "toast-exit" : ""}`}>
      <div className="flex max-w-[calc(100vw-1.5rem)] items-center gap-3 rounded-2xl border border-white/20 bg-white/70 dark:bg-gray-900/70 px-4 py-3.5 sm:px-5 shadow-[0_8px_32px_rgba(0,0,0,0.12)] backdrop-blur-xl">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-green-500/10">
          <CheckCircle2 className="h-5 w-5 text-green-600 dark:text-green-400" />
        </div>
        <span className="text-sm font-medium text-gray-800 dark:text-gray-200">{mensaje}</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Tema claro / oscuro                                                */
/* ------------------------------------------------------------------ */

const CLAVE_TEMA = "magnolias-tema";

function temaInicial() {
  try {
    const guardado = localStorage.getItem(CLAVE_TEMA);
    if (guardado === "claro" || guardado === "oscuro") return guardado;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "oscuro" : "claro";
  } catch {
    return "claro";
  }
}

function BotonTema({ tema, onCambiar }) {
  const oscuro = tema === "oscuro";
  return (
    <button
      type="button"
      onClick={onCambiar}
      aria-label={oscuro ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      title={oscuro ? "Modo claro" : "Modo oscuro"}
      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 lg:h-9 lg:w-9 transition-colors hover:bg-gray-50 hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white dark:focus:ring-blue-500/30"
    >
      {oscuro ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  LoginForm                                                          */
/* ------------------------------------------------------------------ */

function LoginForm({ onLogin, aviso, tema, onCambiarTema }) {
  const [usuario, setUsuario] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!usuario.trim() || !contrasena.trim()) return;
    setCargando(true);
    setError("");
    try {
      const data = await apiLogin(usuario.trim(), contrasena);
      setToken(data.token);
      onLogin();
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-gray-50 px-4 py-10 dark:bg-gray-950">
      <div className="absolute right-5 top-5">
        <BotonTema tema={tema} onCambiar={onCambiarTema} />
      </div>
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <img
            src="/magnoliaslogo.jpeg"
            alt="Magnolias"
            className="h-20 w-20 rounded-2xl object-cover shadow-lg mb-4"
          />
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Calificaciones</h1>
          <p className="text-sm text-gray-400 mt-1">Ciclo escolar 2026</p>
        </div>

        {aviso && (
          <div className="mb-4 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
            {aviso}
          </div>
        )}

        <form onSubmit={handleSubmit} className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 shadow-sm space-y-5">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">Usuario</label>
            <input
              type="text"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              autoFocus
              className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 px-3.5 py-2.5 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">Contrasena</label>
            <input
              type="password"
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 px-3.5 py-2.5 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-500/10 px-4 py-2.5 text-sm text-red-600 dark:text-red-400">{error}</div>
          )}

          <button
            type="submit"
            disabled={cargando || !usuario.trim() || !contrasena.trim()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gray-900 dark:bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-gray-800 dark:hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-gray-200 dark:disabled:bg-gray-700 disabled:text-gray-400 dark:disabled:text-gray-500"
          >
            {cargando && <Loader2 className="h-4 w-4 animate-spin" />}
            Iniciar sesion
          </button>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Vista 1: Credenciales de alumnos                                   */
/* ------------------------------------------------------------------ */

function VistaCredenciales({ alumnos, onActualizar }) {
  const [visibles, setVisibles] = useState({});
  const [copiado, setCopiado] = useState(null);
  const [editando, setEditando] = useState(null);
  const [eliminando, setEliminando] = useState(null);
  const [guardandoEliminacion, setGuardandoEliminacion] = useState(false);
  const [form, setForm] = useState({ nombre: "", cuenta: "", contrasena: "" });
  const [guardando, setGuardando] = useState(false);
  const [exito, setExito] = useState(null);

  const [editandoMaterias, setEditandoMaterias] = useState(null);
  const [todasMaterias, setTodasMaterias] = useState([]);
  const [materiasSeleccionadas, setMateriasSeleccionadas] = useState([]);
  const [busquedaMateria, setBusquedaMateria] = useState("");
  const [guardandoMaterias, setGuardandoMaterias] = useState(false);

  const [agregando, setAgregando] = useState(false);
  const [formNuevoAlumno, setFormNuevoAlumno] = useState({ nombre: "", cuenta: "", contrasena: "" });
  const [materiasNuevas, setMateriasNuevas] = useState([]);
  const [todasMateriasTmp, setTodasMateriasTmp] = useState([]);
  const [busquedaMateriaNueva, setBusquedaMateriaNueva] = useState("");
  const [guardandoNuevo, setGuardandoNuevo] = useState(false);

  const alternar = (id) => {
    setVisibles((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const copiar = (id, valor, tipo) => {
    navigator.clipboard.writeText(valor).then(() => {
      setCopiado(`${id}-${tipo}`);
      setTimeout(() => setCopiado(null), 2000);
    });
  };

  const abrirEditar = (alumno) => {
    setEditando(alumno.id_alumno);
    setForm({ nombre: alumno.nombre, cuenta: alumno.cuenta, contrasena: alumno.contrasena });
  };

  const cerrarEditar = () => {
    setEditando(null);
    setForm({ nombre: "", cuenta: "", contrasena: "" });
  };

  const guardarCambios = async () => {
    if (!form.nombre.trim() || !form.cuenta.trim() || !form.contrasena.trim()) return;
    setGuardando(true);
    try {
      await updateAlumno(editando, form);
      await onActualizar();
      cerrarEditar();
      setExito("Los datos del alumno se guardaron correctamente.");
    } catch (err) {
      console.error("Error al actualizar:", err);
    } finally {
      setGuardando(false);
    }
  };

  const confirmarEliminacion = async () => {
    if (!eliminando) return;
    setGuardandoEliminacion(true);
    try {
      await deleteAlumno(eliminando.id_alumno);
      await onActualizar();
      setExito(`Alumno "${eliminando.nombre}" eliminado junto con su avance.`);
      setEliminando(null);
    } catch (err) {
      console.error("Error al eliminar alumno:", err);
      setEliminando(null);
    } finally {
      setGuardandoEliminacion(false);
    }
  };

  const abrirMaterias = async (alumno) => {
    setEditandoMaterias(alumno.id_alumno);
    setBusquedaMateria("");
    try {
      const [materias, inscripciones] = await Promise.all([
        fetchMaterias(),
        fetchInscripciones(),
      ]);
      setTodasMaterias(materias);
      const asignadas = inscripciones
        .filter((i) => i.id_alumno === alumno.id_alumno)
        .map((i) => i.id_materia);
      setMateriasSeleccionadas(asignadas);
    } catch (err) {
      console.error("Error al cargar materias:", err);
    }
  };

  const cerrarMaterias = () => {
    setEditandoMaterias(null);
    setTodasMaterias([]);
    setMateriasSeleccionadas([]);
    setBusquedaMateria("");
  };

  const toggleMateria = (idMateria) => {
    setMateriasSeleccionadas((prev) =>
      prev.includes(idMateria) ? prev.filter((id) => id !== idMateria) : [...prev, idMateria]
    );
  };

  const crearYAsignarMateria = async () => {
    if (!busquedaMateria.trim()) return;
    try {
      const nueva = await createMateria(busquedaMateria.trim());
      setTodasMaterias((prev) => {
        if (prev.some((m) => m.id_materia === nueva.id_materia)) return prev;
        return [...prev, nueva].sort((a, b) => a.nombre.localeCompare(b.nombre));
      });
      setMateriasSeleccionadas((prev) => [...prev, nueva.id_materia]);
      setBusquedaMateria("");
    } catch (err) {
      console.error("Error al crear materia:", err);
    }
  };

  const guardarMaterias = async () => {
    setGuardandoMaterias(true);
    try {
      await syncInscripciones(editandoMaterias, materiasSeleccionadas);
      await onActualizar();
      cerrarMaterias();
      setExito("Materias actualizadas correctamente.");
    } catch (err) {
      console.error("Error al sincronizar materias:", err);
    } finally {
      setGuardandoMaterias(false);
    }
  };

  const materiasFiltradas = todasMaterias.filter((m) =>
    m.nombre.toLowerCase().includes(busquedaMateria.toLowerCase())
  );

  const existeMateria = todasMaterias.some(
    (m) => m.nombre.toLowerCase() === busquedaMateria.trim().toLowerCase()
  );

  const abrirAgregar = async () => {
    setAgregando(true);
    setFormNuevoAlumno({ nombre: "", cuenta: "", contrasena: "" });
    setMateriasNuevas([]);
    setBusquedaMateriaNueva("");
    try {
      const materias = await fetchMaterias();
      setTodasMateriasTmp(materias);
    } catch (err) {
      console.error("Error al cargar materias:", err);
    }
  };

  const cerrarAgregar = () => {
    setAgregando(false);
    setFormNuevoAlumno({ nombre: "", cuenta: "", contrasena: "" });
    setMateriasNuevas([]);
    setBusquedaMateriaNueva("");
    setTodasMateriasTmp([]);
  };

  const toggleMateriaNueva = (idMateria) => {
    setMateriasNuevas((prev) =>
      prev.includes(idMateria) ? prev.filter((id) => id !== idMateria) : [...prev, idMateria]
    );
  };

  const crearMateriaNueva = async () => {
    if (!busquedaMateriaNueva.trim()) return;
    try {
      const nueva = await createMateria(busquedaMateriaNueva.trim());
      setTodasMateriasTmp((prev) => {
        if (prev.some((m) => m.id_materia === nueva.id_materia)) return prev;
        return [...prev, nueva].sort((a, b) => a.nombre.localeCompare(b.nombre));
      });
      setMateriasNuevas((prev) => [...prev, nueva.id_materia]);
      setBusquedaMateriaNueva("");
    } catch (err) {
      console.error("Error al crear materia:", err);
    }
  };

  const guardarNuevoAlumno = async () => {
    if (!formNuevoAlumno.nombre.trim() || !formNuevoAlumno.cuenta.trim() || !formNuevoAlumno.contrasena.trim()) return;
    setGuardandoNuevo(true);
    try {
      const nuevo = await createAlumno(formNuevoAlumno);
      if (materiasNuevas.length > 0) {
        await syncInscripciones(nuevo.id_alumno, materiasNuevas);
      }
      await onActualizar();
      cerrarAgregar();
      setExito("Alumno agregado correctamente.");
    } catch (err) {
      console.error("Error al crear alumno:", err);
    } finally {
      setGuardandoNuevo(false);
    }
  };

  const materiasFiltradasNuevas = todasMateriasTmp.filter((m) =>
    m.nombre.toLowerCase().includes(busquedaMateriaNueva.toLowerCase())
  );

  const existeMateriaNueva = todasMateriasTmp.some(
    (m) => m.nombre.toLowerCase() === busquedaMateriaNueva.trim().toLowerCase()
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-100">
            <KeyRound className="h-5 w-5 text-gray-400" />
            Credenciales de alumnos
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Cuentas de acceso registradas para el ciclo escolar en curso. Informacion de uso interno.
          </p>
        </div>
        <button
          type="button"
          onClick={abrirAgregar}
          className="inline-flex items-center gap-2 rounded-full bg-gray-900 dark:bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 dark:hover:bg-blue-500"
        >
          <UserPlus className="h-4 w-4" />
          Agregar alumno
        </button>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 text-left text-gray-500 dark:text-gray-400">
              <th className="px-6 py-3 text-xs font-medium uppercase tracking-wide">Nombre</th>
              <th className="px-6 py-3 text-xs font-medium uppercase tracking-wide">Cuenta</th>
              <th className="px-6 py-3 text-xs font-medium uppercase tracking-wide">Contrasena</th>
              <th className="px-6 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {alumnos.map((alumno, idx) => (
              <tr key={alumno.id_alumno} className={`${idx % 2 === 0 ? "bg-white dark:bg-gray-900" : "bg-gray-50/50 dark:bg-gray-800/40"} hover:bg-gray-100/60 dark:hover:bg-gray-800/60 transition-colors`}>
                <td className="px-6 py-4 text-gray-900 dark:text-gray-100">{alumno.nombre}</td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-gray-500 dark:text-gray-400">{alumno.cuenta}</span>
                    <button
                      type="button"
                      onClick={() => copiar(alumno.id_alumno, alumno.cuenta, "cuenta")}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium transition-colors ${
                        copiado === `${alumno.id_alumno}-cuenta`
                          ? "bg-green-100 dark:bg-green-500/15 text-green-700 dark:text-green-300"
                          : "bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700"
                      }`}
                    >
                      {copiado === `${alumno.id_alumno}-cuenta` ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-gray-500 dark:text-gray-400">
                      {visibles[alumno.id_alumno] ? alumno.contrasena : "••••••••••"}
                    </span>
                    <button
                      type="button"
                      onClick={() => alternar(alumno.id_alumno)}
                      className="text-gray-300 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300"
                      aria-label="Mostrar u ocultar contrasena"
                    >
                      {visibles[alumno.id_alumno] ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => copiar(alumno.id_alumno, alumno.contrasena, "contra")}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium transition-colors ${
                        copiado === `${alumno.id_alumno}-contra`
                          ? "bg-green-100 dark:bg-green-500/15 text-green-700 dark:text-green-300"
                          : "bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700"
                      }`}
                    >
                      {copiado === `${alumno.id_alumno}-contra` ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                </td>
                <td className="px-6 py-4 text-right">
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => abrirMaterias(alumno)}
                      className="inline-flex items-center gap-1 rounded-full bg-gray-100 dark:bg-gray-800 px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
                    >
                      <BookOpen className="h-3 w-3" />
                      Asignar materias
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirEditar(alumno)}
                      className="inline-flex items-center gap-1 rounded-full bg-gray-100 dark:bg-gray-800 px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
                    >
                      <Pencil className="h-3 w-3" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => setEliminando(alumno)}
                      className="inline-flex items-center gap-1 rounded-full bg-red-50 dark:bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3 w-3" />
                      Eliminar
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Editar datos del alumno</h3>
              <button
                type="button"
                onClick={cerrarEditar}
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Nombre</label>
                <input
                  type="text"
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 px-3.5 py-2.5 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Cuenta</label>
                <input
                  type="text"
                  value={form.cuenta}
                  onChange={(e) => setForm({ ...form, cuenta: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 px-3.5 py-2.5 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Contrasena</label>
                <input
                  type="text"
                  value={form.contrasena}
                  onChange={(e) => setForm({ ...form, contrasena: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 px-3.5 py-2.5 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={cerrarEditar}
                className="rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={guardarCambios}
                disabled={guardando || !form.nombre.trim() || !form.cuenta.trim() || !form.contrasena.trim()}
                className="inline-flex items-center gap-2 rounded-full bg-gray-900 dark:bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-gray-800 dark:hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-gray-200 dark:disabled:bg-gray-700 disabled:text-gray-400 dark:disabled:text-gray-500"
              >
                {guardando ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {editandoMaterias && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                Asignar materias — {alumnos.find((a) => a.id_alumno === editandoMaterias)?.nombre}
              </h3>
              <button
                type="button"
                onClick={cerrarMaterias}
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative mb-4">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Buscar materia..."
                value={busquedaMateria}
                onChange={(e) => setBusquedaMateria(e.target.value)}
                className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 py-2.5 pl-10 pr-4 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25"
              />
            </div>

            {busquedaMateria.trim() && !existeMateria && (
              <button
                type="button"
                onClick={crearYAsignarMateria}
                className="mb-3 w-full rounded-xl border border-dashed border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-500/10 px-4 py-2.5 text-sm font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-500/20"
              >
                + Crear materia "{busquedaMateria.trim()}" y asignarla
              </button>
            )}

            <div className="max-h-64 overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 p-3">
              {materiasFiltradas.length === 0 ? (
                <p className="text-sm text-gray-400">
                  {busquedaMateria ? "No se encontraron materias." : "No hay materias disponibles."}
                </p>
              ) : (
                <div className="space-y-1">
                  {materiasFiltradas.map((m) => (
                    <label
                      key={m.id_materia}
                      className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                        materiasSeleccionadas.includes(m.id_materia)
                          ? "bg-blue-50 dark:bg-blue-500/10 text-blue-900 dark:text-blue-200"
                          : "text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={materiasSeleccionadas.includes(m.id_materia)}
                        onChange={() => toggleMateria(m.id_materia)}
                        className="h-4 w-4 rounded border-gray-300 dark:border-gray-600 text-blue-600 dark:text-blue-400 focus:ring-blue-500"
                      />
                      {m.nombre}
                    </label>
                  ))}
                </div>
              )}
            </div>

            <p className="mt-2 text-xs text-gray-400">
              {materiasSeleccionadas.length} materia(s) asignada(s)
            </p>

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={cerrarMaterias}
                className="rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={guardarMaterias}
                disabled={guardandoMaterias}
                className="inline-flex items-center gap-2 rounded-full bg-gray-900 dark:bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-gray-800 dark:hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-gray-200 dark:disabled:bg-gray-700 disabled:text-gray-400 dark:disabled:text-gray-500"
              >
                {guardandoMaterias ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {agregando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Agregar nuevo alumno</h3>
              <button
                type="button"
                onClick={cerrarAgregar}
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Nombre</label>
                <input
                  type="text"
                  value={formNuevoAlumno.nombre}
                  onChange={(e) => setFormNuevoAlumno({ ...formNuevoAlumno, nombre: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 px-3.5 py-2.5 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25"
                  placeholder="Nombre completo"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Cuenta</label>
                <input
                  type="text"
                  value={formNuevoAlumno.cuenta}
                  onChange={(e) => setFormNuevoAlumno({ ...formNuevoAlumno, cuenta: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 px-3.5 py-2.5 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25"
                  placeholder="Usuario de acceso"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Contrasena</label>
                <input
                  type="text"
                  value={formNuevoAlumno.contrasena}
                  onChange={(e) => setFormNuevoAlumno({ ...formNuevoAlumno, contrasena: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 px-3.5 py-2.5 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25"
                  placeholder="Contrasena de acceso"
                />
              </div>
            </div>

            <div className="mt-5">
              <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">Materias (opcional)</label>
              <div className="relative mb-3">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Buscar materia..."
                  value={busquedaMateriaNueva}
                  onChange={(e) => setBusquedaMateriaNueva(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 py-2.5 pl-10 pr-4 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25"
                />
              </div>

              {busquedaMateriaNueva.trim() && !existeMateriaNueva && (
                <button
                  type="button"
                  onClick={crearMateriaNueva}
                  className="mb-3 w-full rounded-xl border border-dashed border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-500/10 px-4 py-2.5 text-sm font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-500/20"
                >
                  + Crear materia "{busquedaMateriaNueva.trim()}" y asignarla
                </button>
              )}

              <div className="max-h-48 overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 p-3">
                {materiasFiltradasNuevas.length === 0 ? (
                  <p className="text-sm text-gray-400">
                    {busquedaMateriaNueva ? "No se encontraron materias." : "No hay materias disponibles."}
                  </p>
                ) : (
                  <div className="space-y-1">
                    {materiasFiltradasNuevas.map((m) => (
                      <label
                        key={m.id_materia}
                        className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                          materiasNuevas.includes(m.id_materia)
                            ? "bg-blue-50 dark:bg-blue-500/10 text-blue-900 dark:text-blue-200"
                            : "text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={materiasNuevas.includes(m.id_materia)}
                          onChange={() => toggleMateriaNueva(m.id_materia)}
                          className="h-4 w-4 rounded border-gray-300 dark:border-gray-600 text-blue-600 dark:text-blue-400 focus:ring-blue-500"
                        />
                        {m.nombre}
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {materiasNuevas.length > 0 && (
                <p className="mt-2 text-xs text-gray-400">
                  {materiasNuevas.length} materia(s) seleccionada(s)
                </p>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={cerrarAgregar}
                className="rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={guardarNuevoAlumno}
                disabled={guardandoNuevo}
                className="inline-flex items-center gap-2 rounded-full bg-gray-900 dark:bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-gray-800 dark:hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-gray-200 dark:disabled:bg-gray-700 disabled:text-gray-400 dark:disabled:text-gray-500"
              >
                {guardandoNuevo ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {eliminando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Eliminar alumno</h3>
              <button
                type="button"
                onClick={() => setEliminando(null)}
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Se eliminara a <span className="font-medium">{eliminando.nombre}</span> junto con
              todo su avance, calificaciones e inscripciones. Esta accion no se puede deshacer.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEliminando(null)}
                className="rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarEliminacion}
                disabled={guardandoEliminacion}
                className="inline-flex items-center gap-2 rounded-full bg-red-600 px-5 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-gray-200 dark:disabled:bg-gray-700 disabled:text-gray-400 dark:disabled:text-gray-500"
              >
                {guardandoEliminacion && <Loader2 className="h-4 w-4 animate-spin" />}
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      <Toast mensaje={exito} onclose={() => setExito(null)} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Vista 2: Registro semanal (multi-materia)                          */
/* ------------------------------------------------------------------ */

function VistaRegistro({ alumnos, materias, inscripciones, progreso, onRegistrar, onRegistrarLote }) {
  const [alumnoId, setAlumnoId] = useState("");
  const [materiasIds, setMateriasIds] = useState([]);
  const [hito, setHito] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  const materiasDisponibles = useMemo(() => {
    return inscripciones
      .filter((i) => i.id_alumno === Number(alumnoId))
      .map((i) => {
        const materia = materias.find((m) => m.id_materia === i.id_materia);
        return {
          id_alumno: i.id_alumno,
          id_materia: i.id_materia,
          nombre: materia?.nombre ?? "Materia sin registrar",
        };
      });
  }, [alumnoId, inscripciones, materias]);

  const manejarAlumno = (valor) => {
    setAlumnoId(valor);
    setMateriasIds([]);
    setHito("");
  };

  const toggleMateria = (idMateria) => {
    setMateriasIds((prev) =>
      prev.includes(idMateria) ? prev.filter((id) => id !== idMateria) : [...prev, idMateria]
    );
  };

  const seleccionarTodas = () => {
    setMateriasIds(materiasDisponibles.map((m) => m.id_materia));
  };

  const limpiarSeleccion = () => {
    setMateriasIds([]);
  };

  const todasSeleccionadas = materiasDisponibles.length > 0 && materiasIds.length === materiasDisponibles.length;

  const manejarRegistro = async () => {
    if (!alumnoId || materiasIds.length === 0 || !hito) return;
    setGuardando(true);
    if (materiasIds.length === 1) {
      await onRegistrar(Number(alumnoId), materiasIds[0], hito);
    } else {
      await onRegistrarLote(Number(alumnoId), hito, materiasIds);
    }
    setGuardando(false);
    setMensaje(`${materiasIds.length} materia(s) registrada(s) correctamente.`);
    setMateriasIds([]);
    setHito("");
  };

  const alumnoSeleccionado = alumnos.find((a) => a.id_alumno === Number(alumnoId));

  const campoSelect =
    "w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 px-3.5 py-2.5 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25 disabled:cursor-not-allowed disabled:bg-gray-50 dark:disabled:bg-gray-800 disabled:text-gray-300 dark:disabled:text-gray-600";

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-100">Registro semanal</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Selecciona al alumno, las materias correspondientes y el hito a evaluar para registrar su avance.
        </p>
      </div>

      <div className="space-y-5 rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-sm sm:p-6">
        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">Alumno</label>
          <select value={alumnoId} onChange={(e) => manejarAlumno(e.target.value)} className={campoSelect}>
            <option value="">Selecciona un alumno</option>
            {alumnos.map((a) => (
              <option key={a.id_alumno} value={a.id_alumno}>
                {a.nombre}
              </option>
            ))}
          </select>
        </div>

        {alumnoId ? (
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Materias</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={seleccionarTodas}
                  disabled={todasSeleccionadas}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-200 disabled:text-gray-300 dark:disabled:text-gray-600"
                >
                  Seleccionar todas
                </button>
                <span className="text-gray-300 dark:text-gray-500">|</span>
                <button
                  type="button"
                  onClick={limpiarSeleccion}
                  disabled={materiasIds.length === 0}
                  className="text-xs font-medium text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:text-gray-300 dark:disabled:text-gray-600"
                >
                  Limpiar
                </button>
              </div>
            </div>
            <div className="max-h-48 overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 p-3">
              {materiasDisponibles.length === 0 ? (
                <p className="text-sm text-gray-400">Este alumno no tiene materias asignadas.</p>
              ) : (
                <div className="space-y-1">
                  {materiasDisponibles.map((m) => (
                    <label
                      key={m.id_materia}
                      className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                        materiasIds.includes(m.id_materia) ? "bg-blue-50 dark:bg-blue-500/10 text-blue-900 dark:text-blue-200" : "text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={materiasIds.includes(m.id_materia)}
                        onChange={() => toggleMateria(m.id_materia)}
                        className="h-4 w-4 rounded border-gray-300 dark:border-gray-600 text-blue-600 dark:text-blue-400 focus:ring-blue-500"
                      />
                      {m.nombre}
                    </label>
                  ))}
                </div>
              )}
            </div>
            {materiasIds.length > 0 && (
              <p className="mt-1.5 text-xs text-gray-400">{materiasIds.length} materia(s) seleccionada(s)</p>
            )}
          </div>
        ) : null}

        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">Hito</label>
          <select
            value={hito}
            onChange={(e) => setHito(e.target.value)}
            disabled={materiasIds.length === 0}
            className={campoSelect}
          >
            <option value="">
              {materiasIds.length > 0 ? "Selecciona un hito" : "Primero selecciona las materias"}
            </option>
            {HITOS.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={manejarRegistro}
          disabled={!alumnoId || materiasIds.length === 0 || !hito || guardando}
          className="inline-flex items-center gap-2 rounded-full bg-gray-900 dark:bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-gray-800 dark:hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-gray-200 dark:disabled:bg-gray-700 disabled:text-gray-400 dark:disabled:text-gray-500"
        >
          {guardando ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4" />
          )}
          Registrar avance
        </button>
      </div>

      {alumnoSeleccionado ? (
        <p className="text-xs text-gray-400">
          Registrando para {alumnoSeleccionado.nombre}
          {hito ? ` — hito ${hito}` : ""}
        </p>
      ) : null}

      <Toast mensaje={mensaje} onclose={() => setMensaje(null)} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Vista 3: Avance individual                                         */
/* ------------------------------------------------------------------ */

function VistaAvance({ alumnos, materias, inscripciones, progreso, notasMateria }) {
  const [alumnoId, setAlumnoId] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const [hitoSeleccionado, setHitoSeleccionado] = useState("todos");
  const [hitoDesde, setHitoDesde] = useState(HITOS[0]);
  const [hitoHasta, setHitoHasta] = useState(HITOS[HITOS.length - 1]);
  const [previa, setPrevia] = useState(null);

  const nombreAlumnoSel =
    alumnos.find((a) => a.id_alumno === Number(alumnoId))?.nombre ?? "";

  // si solo hay un alumno visible (padre), entra directo a su hijo
  useEffect(() => {
    if (!alumnoId && alumnos.length === 1) {
      setAlumnoId(String(alumnos[0].id_alumno));
    }
  }, [alumnos, alumnoId]);

  const datos = useMemo(() => {
    if (!alumnoId) return [];
    return inscripciones
      .filter((i) => i.id_alumno === Number(alumnoId))
      .map((i) => {
        const materia = materias.find((m) => m.id_materia === i.id_materia);
          const hitos = HITOS.map((h) => {
            const registro = progreso.find(
              (p) => p.id_alumno === i.id_alumno && p.id_materia === i.id_materia && p.hito === h
            );
            return {
              hito: h,
              cumplio: !!registro?.cumplio,
              fecha_registro: registro?.fecha_registro,
              nota: registro?.calificacion ?? null,
              fecha_entrega: registro?.fecha_entrega ?? null,
              comentario: registro?.comentario ?? null,
              sincronizado_en: registro?.sincronizado_en ?? null,
            };
          });
        return { materia, hitos };
      });
  }, [alumnoId, inscripciones, materias, progreso]);

  const filtrarHitos = (hitos) => {
    let resultado = hitos;
    if (hitoSeleccionado === "rango") {
      const iDesde = HITOS.indexOf(hitoDesde);
      const iHasta = HITOS.indexOf(hitoHasta);
      const [lo, hi] = iDesde <= iHasta ? [iDesde, iHasta] : [iHasta, iDesde];
      resultado = resultado.filter((h) => {
        const i = HITOS.indexOf(h.hito);
        return i >= lo && i <= hi;
      });
    } else if (hitoSeleccionado !== "todos") {
      resultado = resultado.filter((h) => h.hito === hitoSeleccionado);
    }
    if (filtro === "entregados") resultado = resultado.filter((h) => h.cumplio);
    if (filtro === "pendientes") resultado = resultado.filter((h) => !h.cumplio);
    return resultado;
  };

  const opciones = [
    { id: "todos", nombre: "Todos" },
    { id: "entregados", nombre: "Entregados" },
    { id: "pendientes", nombre: "Pendientes" },
  ];

  const alumnoNombre = alumnos.find((a) => a.id_alumno === Number(alumnoId))?.nombre ?? "";

  const descargarPDF = () => {
    if (!alumnoId || datos.length === 0) return;
    generarPDFAvance({ alumnoNombre, datos, filtro, hitoSeleccionado, hitoDesde, hitoHasta });
  };

  const descargarExcel = () => {
    if (!alumnoId || datos.length === 0) return;
    generarExcelAvance({ alumnoNombre, datos, filtro, hitoSeleccionado, hitoDesde, hitoHasta });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-100">Avance individual</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Consulta el avance de un alumno especifico, materia por materia.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <select
            value={alumnoId}
            onChange={(e) => setAlumnoId(e.target.value)}
            className="w-full rounded-full border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 py-2.5 pl-10 pr-4 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25"
          >
            <option value="">Buscar alumno</option>
            {alumnos.map((a) => (
              <option key={a.id_alumno} value={a.id_alumno}>
                {a.nombre}
              </option>
            ))}
          </select>
        </div>

        <select
          value={hitoSeleccionado}
          onChange={(e) => setHitoSeleccionado(e.target.value)}
          className="w-full rounded-full border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 px-4 py-2.5 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25 sm:w-auto"
        >
          <option value="todos">Todos los hitos</option>
          <option value="rango">Rango de hitos</option>
          {HITOS.map((h) => (
            <option key={h} value={h}>
              Hito {h}
            </option>
          ))}
        </select>

        {hitoSeleccionado === "rango" && (
          <>
            <select
              value={hitoDesde}
              onChange={(e) => setHitoDesde(e.target.value)}
              className="w-full rounded-full border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 px-4 py-2.5 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25 sm:w-auto"
            >
              <option value="" disabled>Desde</option>
              {HITOS.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
            <select
              value={hitoHasta}
              onChange={(e) => setHitoHasta(e.target.value)}
              className="w-full rounded-full border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 px-4 py-2.5 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25 sm:w-auto"
            >
              <option value="" disabled>Hasta</option>
              {HITOS.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </>
        )}

        <div className="inline-flex items-center rounded-full bg-gray-100 dark:bg-gray-800 p-1">
          {opciones.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => setFiltro(o.id)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                filtro === o.id ? "bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm" : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
              }`}
            >
              {o.nombre}
            </button>
          ))}
        </div>

        {alumnoId && datos.length > 0 && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={descargarPDF}
              className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 py-1.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              <Download className="h-3.5 w-3.5" />
              PDF
            </button>
            <button
              type="button"
              onClick={descargarExcel}
              className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 py-1.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </button>
          </div>
        )}
      </div>

      {!alumnoId ? (
        <p className="rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 px-4 py-10 text-center text-sm text-gray-400">
          Selecciona un alumno para ver su avance.
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {datos.map(({ materia, hitos }) => {
            const hitosFiltrados = filtrarHitos(hitos);
            const global = notasMateria?.find(
              (n) =>
                n.id_alumno === Number(alumnoId) &&
                n.id_materia === materia?.id_materia
            );
            return (
              <div key={materia?.id_materia} className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-100">
                    <BookOpen className="h-4 w-4 text-gray-400" />
                    {materia?.nombre}
                  </h3>
                  {global?.calificacion_global != null && (
                    <span className="rounded-full bg-blue-50 dark:bg-blue-500/10 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:text-blue-300">
                      Global: {Number(global.calificacion_global).toFixed(1)}
                    </span>
                  )}
                </div>
                {hitosFiltrados.length === 0 ? (
                  <p className="text-sm text-gray-400">No hay hitos en esta categoria.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {hitosFiltrados.map((h) => (
                      <TooltipFlotante
                        key={h.hito}
                        interactivo
                        contenido={
                          <ContenidoEvidencia
                            base={`Hito ${h.hito}`}
                            nota={h.nota}
                            fechaEntrega={h.fecha_entrega}
                            comentario={h.comentario}
                            sincronizado={h.sincronizado_en}
                            entregado={h.cumplio}
                            entrega={{
                              idAlumno: Number(alumnoId),
                              idMateria: materia?.id_materia,
                              hito: h.hito,
                              titulo: `${nombreAlumnoSel} · ${materia?.nombre ?? ""} · Hito ${h.hito}`,
                            }}
                            onVerEntrega={setPrevia}
                          />
                        }
                      >
                        <div className="flex items-center gap-1.5 rounded-full border border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 px-2.5 py-1">
                          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{h.hito}</span>
                          {h.nota != null && (
                            <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">{h.nota}</span>
                          )}
                          <StatusChip entregado={h.cumplio} />
                        </div>
                      </TooltipFlotante>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {previa && <ModalVistaPrevia entrega={previa} onCerrar={() => setPrevia(null)} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Vista: Auditoria (bitacora de sync + registros con evidencia)      */
/* ------------------------------------------------------------------ */

function VistaAuditoria({ alumnos, materias, progreso, bitacora }) {
  const [filtroAlumno, setFiltroAlumno] = useState("");
  const [filtroMateria, setFiltroMateria] = useState("");
  const [filtroOrigen, setFiltroOrigen] = useState("todos");
  const [filtroHito, setFiltroHito] = useState("todos");
  const [busqueda, setBusqueda] = useState("");

  const nombreAlumno = useCallback(
    (id) => alumnos.find((a) => a.id_alumno === id)?.nombre ?? `Alumno ${id}`,
    [alumnos]
  );
  const nombreMateria = useCallback(
    (id) => materias.find((m) => m.id_materia === id)?.nombre ?? `Materia ${id}`,
    [materias]
  );

  const registros = useMemo(() => {
    const q = normalizarTexto(busqueda);
    return progreso
      .filter((p) => {
        if (filtroAlumno && p.id_alumno !== Number(filtroAlumno)) return false;
        if (filtroMateria && p.id_materia !== Number(filtroMateria)) return false;
        if (filtroOrigen !== "todos" && (p.origen ?? "manual") !== filtroOrigen) return false;
        if (filtroHito !== "todos" && p.hito !== filtroHito) return false;
        if (q) {
          const heno = normalizarTexto(
            `${nombreAlumno(p.id_alumno)} ${nombreMateria(p.id_materia)} ${p.hito} ${
              p.comentario ?? ""
            } ${p.actividad_canvas ?? ""}`
          );
          if (!heno.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const na = nombreAlumno(a.id_alumno).localeCompare(nombreAlumno(b.id_alumno));
        if (na !== 0) return na;
        return String(a.hito).localeCompare(String(b.hito));
      });
  }, [progreso, filtroAlumno, filtroMateria, filtroOrigen, filtroHito, busqueda, nombreAlumno, nombreMateria]);

  const alumnosIds = useMemo(() => [...new Set(progreso.map((p) => p.id_alumno))], [progreso]);

  const campoSelect =
    "w-full rounded-full border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 px-3.5 py-2 text-sm text-gray-900 sm:w-auto dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25";

  const fmt = (iso) => {
    if (!iso) return "-";
    try {
      return new Date(iso).toLocaleString("es-MX", {
        day: "2-digit",
        month: "2-digit",
        year: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "-";
    }
  };

  const fmtDuracion = (ms) => (ms != null ? `${(ms / 1000).toFixed(1)} s` : "-");

  const totalConOrigen = registros.filter((r) => (r.origen ?? "manual") === "canvas").length;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-100">Auditoria</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Historial de sincronizaciones con Canvas y evidencia de cada registro: entrega, comentario y origen.
        </p>
      </div>

      {/* Bitacora de sincronizaciones */}
      <div className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-sm sm:p-5">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
          <History className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          Historial de sincronizaciones
        </h3>
        {!bitacora || bitacora.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-200 dark:border-gray-700 px-4 py-6 text-center text-sm text-gray-400">
            Aun no hay sincronizaciones registradas. Presiona "Sincronizar" en la Matriz general.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-800 text-xs uppercase tracking-wide text-gray-400">
                  <th className="px-2 py-2 font-medium">Fecha</th>
                  <th className="px-2 py-2 font-medium">Duracion</th>
                  <th className="px-2 py-2 font-medium">Alumnos</th>
                  <th className="px-2 py-2 font-medium">Hitos</th>
                  <th className="px-2 py-2 font-medium">Califs.</th>
                  <th className="px-2 py-2 font-medium">Globales</th>
                  <th className="px-2 py-2 font-medium">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {bitacora.map((b) => {
                  const errores = Array.isArray(b.errores) ? b.errores : [];
                  const sinMatch = Array.isArray(b.actividades_sin_match)
                    ? b.actividades_sin_match
                    : [];
                  const cursosSin = Array.isArray(b.cursos_sin_match) ? b.cursos_sin_match : [];
                  const materiasNuevas = Array.isArray(b.materias_creadas_nombres)
                    ? b.materias_creadas_nombres
                    : [];
                  const conError = (b.alumnos_error ?? 0) > 0 || errores.length > 0;
                  return (
                    <tr key={b.id} className="border-b border-gray-50 dark:border-gray-800 text-gray-700 dark:text-gray-300">
                      <td className="whitespace-nowrap px-2 py-2">{fmt(b.iniciado_en)}</td>
                      <td className="whitespace-nowrap px-2 py-2">{fmtDuracion(b.duracion_ms)}</td>
                      <td className="whitespace-nowrap px-2 py-2">
                        <span className="font-medium text-gray-900 dark:text-gray-100">{b.alumnos_ok ?? 0}</span>
                        {conError && (
                          <span className="ml-1 text-red-500 dark:text-red-400">({b.alumnos_error} err.)</span>
                        )}
                      </td>
                      <td className="px-2 py-2">{b.hitos_marcados ?? 0}</td>
                      <td className="px-2 py-2">{b.calificaciones ?? 0}</td>
                      <td className="px-2 py-2">{b.global_actualizadas ?? 0}</td>
                      <td className="px-2 py-2">
                        {errores.length === 0 && sinMatch.length === 0 && cursosSin.length === 0 ? (
                          <span className="inline-flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Limpia
                          </span>
                        ) : (
                          <details className="text-xs text-gray-500 dark:text-gray-400">
                            <summary className="cursor-pointer font-medium text-gray-600 dark:text-gray-300">
                              Ver ({errores.length + sinMatch.length + cursosSin.length})
                            </summary>
                            <ul className="mt-1 max-w-md list-inside list-disc space-y-0.5 pl-1">
                              {errores.map((e, i) => (
                                <li key={`e${i}`} className="text-red-600 dark:text-red-400">
                                  {e.alumno}: {e.error}
                                </li>
                              ))}
                              {cursosSin.map((c, i) => (
                                <li key={`c${i}`}>Curso sin materia: {c}</li>
                              ))}
                              {sinMatch.map((s, i) => (
                                <li key={`s${i}`}>Sin hito: {s}</li>
                              ))}
                            </ul>
                          </details>
                        )}
                        {(b.materias_creadas ?? 0) > 0 && (
                          <div className="mt-0.5 text-xs text-emerald-600 dark:text-emerald-400">
                            {b.materias_creadas} materia
                            {(b.materias_creadas ?? 0) > 1 ? "s" : ""} nueva
                            {(b.materias_creadas ?? 0) > 1 ? "s" : ""} ({b.inscripciones_creadas ?? 0}{" "}
                            insc.)
                            {materiasNuevas.length > 0 && (
                              <span className="text-gray-500 dark:text-gray-400">: {materiasNuevas.join(", ")}</span>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Registros con evidencia */}
      <div className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
            <FileSearch className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            Registros con evidencia
            <span className="font-normal text-gray-400">({registros.length})</span>
          </h3>
          <div className="relative w-full sm:w-auto">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar alumno, materia, comentario..."
              className="w-full rounded-full border border-gray-200 sm:w-64 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 py-2 pl-9 pr-4 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25"
            />
          </div>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          <select value={filtroAlumno} onChange={(e) => setFiltroAlumno(e.target.value)} className={campoSelect}>
            <option value="">Todos los alumnos</option>
            {alumnosIds.map((id) => (
              <option key={id} value={id}>
                {nombreAlumno(id)}
              </option>
            ))}
          </select>
          <select value={filtroMateria} onChange={(e) => setFiltroMateria(e.target.value)} className={campoSelect}>
            <option value="">Todas las materias</option>
            {materias.map((m) => (
              <option key={m.id_materia} value={m.id_materia}>
                {m.nombre}
              </option>
            ))}
          </select>
          <select value={filtroHito} onChange={(e) => setFiltroHito(e.target.value)} className={campoSelect}>
            <option value="todos">Todos los hitos</option>
            {HITOS.map((h) => (
              <option key={h} value={h}>
                Hito {h}
              </option>
            ))}
          </select>
          <select value={filtroOrigen} onChange={(e) => setFiltroOrigen(e.target.value)} className={campoSelect}>
            <option value="todos">Todos los origenes</option>
            <option value="canvas">Canvas</option>
            <option value="manual">Manual</option>
          </select>
          <span className="self-center text-xs text-gray-400">
            {totalConOrigen} de {registros.length} vienen de Canvas
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className="border-b border-gray-100 dark:border-gray-800 text-xs uppercase tracking-wide text-gray-400">
                <th className="px-2 py-2 font-medium">Alumno</th>
                <th className="px-2 py-2 font-medium">Materia</th>
                <th className="px-2 py-2 font-medium">Hito</th>
                <th className="px-2 py-2 font-medium">Estado</th>
                <th className="px-2 py-2 font-medium">Calif.</th>
                <th className="px-2 py-2 font-medium">F. entrega</th>
                <th className="px-2 py-2 font-medium">Comentario</th>
                <th className="px-2 py-2 font-medium">Actividad en Canvas</th>
                <th className="px-2 py-2 font-medium">Origen</th>
                <th className="px-2 py-2 font-medium">Sincronizado</th>
              </tr>
            </thead>
            <tbody>
              {registros.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-2 py-8 text-center text-sm text-gray-400">
                    No hay registros que coincidan con los filtros.
                  </td>
                </tr>
              ) : (
                registros.map((p) => {
                  const origen = p.origen ?? "manual";
                  const comentario = p.comentario ?? null;
                  return (
                    <tr key={p.id_progreso} className="border-b border-gray-50 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800">
                      <td className="whitespace-nowrap px-2 py-2 text-gray-900 dark:text-gray-100">
                        {nombreAlumno(p.id_alumno)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2">{nombreMateria(p.id_materia)}</td>
                      <td className="whitespace-nowrap px-2 py-2 font-medium">{p.hito}</td>
                      <td className="px-2 py-2">
                        {p.cumplio ? (
                          <CheckCircle2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                        ) : (
                          <span className="text-xs text-gray-400">Pendiente</span>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        {p.calificacion != null ? (
                          <span className="font-semibold text-blue-700 dark:text-blue-300">{p.calificacion}</span>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2">{fmt(p.fecha_entrega)}</td>
                      <td className="max-w-xs px-2 py-2">
                        {comentario ? (
                          <TooltipFlotante
                            contenido={
                              <div>
                                <p className="text-xs font-semibold text-gray-900 dark:text-gray-100">Comentario</p>
                                <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-line text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                                  {comentario}
                                </p>
                              </div>
                            }
                          >
                            <span className="block truncate text-gray-600 dark:text-gray-300">
                              {comentario.replace(/\n+/g, " | ")}
                            </span>
                          </TooltipFlotante>
                        ) : (
                          <span className="text-gray-300 dark:text-gray-500">-</span>
                        )}
                      </td>
                      <td className="max-w-xs px-2 py-2">
                        {p.actividad_canvas ? (
                          <TooltipFlotante
                            contenido={
                              <div>
                                <p className="text-xs font-semibold text-gray-900 dark:text-gray-100">Actividad en Canvas</p>
                                <p className="mt-1 text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                                  {p.actividad_canvas}
                                </p>
                              </div>
                            }
                          >
                            <span className="block truncate text-gray-500 dark:text-gray-400">
                              {p.actividad_canvas}
                            </span>
                          </TooltipFlotante>
                        ) : (
                          <span className="text-gray-300 dark:text-gray-500">-</span>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                            origen === "canvas"
                              ? "bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300"
                              : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300"
                          }`}
                        >
                          {origen === "canvas" ? "Canvas" : "Manual"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-gray-500 dark:text-gray-400">
                        {fmt(p.sincronizado_en)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {registros.length > 300 && (
          <p className="mt-3 text-xs text-gray-400">
            Mostrando {registros.length} registros. Usa los filtros para reducir la lista.
          </p>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Vista 4: Matriz general                                             */
/* ------------------------------------------------------------------ */

function ReporteSync({ reporte, onCerrar }) {
  const conErrores = (reporte.errores || []).length > 0;
  return (
    <div className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Sincronizacion con Canvas</h3>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
            {reporte.alumnos_ok ?? 0} alumnos sincronizados
            {(reporte.alumnos_error ?? 0) > 0 && (
              <span className="text-red-500 dark:text-red-400">, {reporte.alumnos_error} con error</span>
            )}
            {" · "}
            {reporte.hitos_marcados ?? 0} hitos marcados
            {" · "}
            {reporte.calificaciones ?? 0} calificaciones de actividad
            {" · "}
            {reporte.global_actualizadas ?? 0} calificaciones globales
            {(reporte.materias_creadas ?? 0) > 0 && (
              <span className="text-emerald-600 dark:text-emerald-400">
                {" · "}
                {reporte.materias_creadas} materias nuevas
              </span>
            )}
            {(reporte.inscripciones_creadas ?? 0) > 0 && (
              <span className="text-emerald-600 dark:text-emerald-400">
                {" · "}
                {reporte.inscripciones_creadas} inscripciones nuevas
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onCerrar}
          className="rounded-full p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 dark:hover:text-gray-300"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {(reporte.errores || []).length > 0 && (
        <ul className="mt-3 space-y-1 rounded-xl bg-red-50 dark:bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
          {reporte.errores.map((e, i) => (
            <li key={i}>
              <span className="font-semibold">{e.alumno}:</span> {e.error}
            </li>
          ))}
        </ul>
      )}

      {(reporte.materias_creadas_nombres || []).length > 0 && (
        <div className="mt-3 text-xs text-gray-500 dark:text-gray-400">
          <span className="font-medium text-emerald-700 dark:text-emerald-300">Materias nuevas creadas:</span>{" "}
          {reporte.materias_creadas_nombres.join(", ")}
        </div>
      )}

      {(reporte.cursos_sin_match || []).length > 0 && (
        <div className="mt-3 text-xs text-gray-500 dark:text-gray-400">
          <span className="font-medium text-gray-700 dark:text-gray-300">Cursos sin materia asignada:</span>{" "}
          {reporte.cursos_sin_match.join(", ")}
        </div>
      )}

      {(reporte.actividades_sin_match || []).length > 0 && (
        <details className="mt-2 text-xs text-gray-500 dark:text-gray-400">
          <summary className="cursor-pointer font-medium text-gray-700 dark:text-gray-300">
            Actividades sin hito asignado ({reporte.actividades_sin_match.length})
          </summary>
          <ul className="mt-1 list-inside list-disc pl-2">
            {reporte.actividades_sin_match.slice(0, 40).map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function fechaEmisionBoleta() {
  return new Date().toLocaleDateString("es-MX", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/* ------------------------------------------------------------------ */
/*  Boleta de calificaciones                                           */
/* ------------------------------------------------------------------ */

function BoletaDoc({ alumnoNombre, filas, promedio, fecha, pagina = 1, totalPaginas = 1 }) {
  return (
    <div className="boleta-sheet">
      <div className="boleta-cabecera">
        <img src="/magnoliaslogo.jpeg" alt={ESCUELA} className="boleta-logo" />
        <div className="boleta-marca">
          <div className="boleta-escuela">{ESCUELA.toUpperCase()}</div>
          <div className="boleta-lema">{LEYENDA}</div>
        </div>
        <div className="boleta-doc">
          <div className="boleta-titulo">Boleta de calificaciones</div>
          <div className="boleta-ciclo">Ciclo escolar {CICLO_ESCOLAR}</div>
        </div>
      </div>

      <div className="boleta-filetes">
        <span />
        <span />
      </div>

      <div className="boleta-datos">
        <div>
          <div className="boleta-label">Alumno</div>
          <div className="boleta-alumno">{alumnoNombre}</div>
        </div>
        <div className="boleta-fecha">
          <div className="boleta-label">Emitida el</div>
          <div className="boleta-fecha-valor">{fecha}</div>
        </div>
      </div>

      <table className="boleta-tabla">
        <thead>
          <tr>
            <th>Materia</th>
            <th className="num">Calificación final</th>
          </tr>
        </thead>
        <tbody>
          {filas.length === 0 ? (
            <tr>
              <td colSpan={2} className="vacio">
                Sin calificaciones registradas
              </td>
            </tr>
          ) : (
            filas.map((fila, idx) => (
              <tr key={`${fila.materia}-${idx}`} className={idx % 2 === 1 ? "alt" : ""}>
                <td>{fila.materia}</td>
                <td
                  className={
                    "num nota" +
                    (fila.calificacion != null && fila.calificacion < MIN_APROBATORIA ? " reprobada" : "")
                  }
                >
                  {fila.calificacion != null ? fila.calificacion.toFixed(1) : "—"}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      <div className="boleta-cierre">
        <div className="boleta-escala">
          Escala 0 – 100
          <br />
          Mínima aprobatoria: {MIN_APROBATORIA}
          {filas.some((f) => f.calificacion == null) && (
            <>
              <br />— sin calificación registrada
            </>
          )}
        </div>
        <div className="boleta-promedio">
          <div className="boleta-label">Promedio general</div>
          <div className="valor">{promedio != null ? promedio.toFixed(1) : "—"}</div>
        </div>
      </div>

      <div className="boleta-espacio" />

      <div className="boleta-docentes">
        <div className="boleta-label">Planta docente</div>
        <div className="lista">
          {DOCENTES_BOLETA.map((nombre) => (
            <div key={nombre} className="nombre">
              {nombre}
            </div>
          ))}
        </div>
      </div>

      <div className="boleta-espacio" />

      <div className="boleta-firmas">
        <div className="boleta-firma">
          <div className="linea" />
          <div className="rol">Docente</div>
        </div>
        <div className="boleta-firma">
          <div className="linea" />
          <div className="quien">{DIRECTORA}</div>
          <div className="rol">Dirección</div>
        </div>
      </div>

      <div className="boleta-pie">
        <span>
          {ESCUELA} · Ciclo escolar {CICLO_ESCOLAR}
        </span>
        <span>
          Página {pagina} de {totalPaginas}
        </span>
      </div>
    </div>
  );
}

function VistaBoletas({ alumnos, materias, inscripciones, notasMateria }) {
  const [alumnoId, setAlumnoId] = useState("");
  const fecha = fechaEmisionBoleta();

  const construir = useCallback(
    (alumno) => {
      const filas = inscripciones
        .filter((i) => i.id_alumno === alumno.id_alumno)
        .map((i) => {
          const materia = materias.find((m) => m.id_materia === i.id_materia);
          const nota = notasMateria?.find(
            (n) => n.id_alumno === i.id_alumno && n.id_materia === i.id_materia
          );
          const valor =
            nota?.calificacion_global != null ? Number(nota.calificacion_global) : null;
          return {
            materia: materia?.nombre ?? "Materia",
            calificacion: Number.isFinite(valor) ? valor : null,
          };
        })
        .sort((a, b) => a.materia.localeCompare(b.materia, "es"));

      const conNota = filas.filter((f) => f.calificacion != null).map((f) => f.calificacion);
      const promedio = conNota.length
        ? conNota.reduce((suma, v) => suma + v, 0) / conNota.length
        : null;

      return { filas, promedio };
    },
    [inscripciones, materias, notasMateria]
  );

  const alumnoSel = alumnos.find((a) => a.id_alumno === Number(alumnoId)) ?? null;
  const boletaSel = useMemo(() => (alumnoSel ? construir(alumnoSel) : null), [alumnoSel, construir]);

  const boletasTodas = useMemo(
    () =>
      alumnos
        .map((a) => ({ alumnoNombre: a.nombre, ...construir(a) }))
        .filter((b) => b.filas.length > 0),
    [alumnos, construir]
  );

  const descargarUno = () => {
    if (!alumnoSel || !boletaSel || boletaSel.filas.length === 0) return;
    generarPDFBoleta({
      alumnoNombre: alumnoSel.nombre,
      filas: boletaSel.filas,
      promedio: boletaSel.promedio,
      fecha,
    });
  };

  const descargarTodas = () => {
    if (boletasTodas.length === 0) return;
    generarPDFBoletas({ boletas: boletasTodas, fecha });
  };

  const sinDatos = !alumnoSel || (boletaSel?.filas.length ?? 0) === 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-100">
          Boletas de calificaciones
        </h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Genera la boleta final de cada alumno con el formato de la institución.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <select
            value={alumnoId}
            onChange={(e) => setAlumnoId(e.target.value)}
            className="w-full rounded-full border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 py-2.5 pl-10 pr-4 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25"
          >
            <option value="">Buscar alumno</option>
            {alumnos.map((a) => (
              <option key={a.id_alumno} value={a.id_alumno}>
                {a.nombre}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={descargarUno}
          disabled={sinDatos}
          className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" />
          PDF del alumno
        </button>

        <button
          type="button"
          onClick={descargarTodas}
          disabled={boletasTodas.length === 0}
          className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" />
          Todas ({boletasTodas.length})
        </button>
      </div>

      {!alumnoId ? (
        <p className="rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 px-4 py-10 text-center text-sm text-gray-400">
          Selecciona un alumno para ver su boleta.
        </p>
      ) : (
        <div className="boleta-canvas">
          <BoletaDoc
            alumnoNombre={alumnoSel?.nombre ?? ""}
            filas={boletaSel?.filas ?? []}
            promedio={boletaSel?.promedio ?? null}
            fecha={fecha}
          />
        </div>
      )}
    </div>
  );
}

function VistaMatriz({ alumnos, materias, inscripciones, progreso, notasMateria, onActualizar, onRegistrar, soloLectura = false }) {
  const [eliminando, setEliminando] = useState(null);
  const [registrando, setRegistrando] = useState(null);
  const [exito, setExito] = useState(null);
  const [guardandoEliminacion, setGuardandoEliminacion] = useState(false);
  const [guardandoRegistro, setGuardandoRegistro] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [reporte, setReporte] = useState(null);
  const [previa, setPrevia] = useState(null);

  const grupos = useMemo(() => {
    return alumnos.map((alumno) => {
      const filas = inscripciones
        .filter((i) => i.id_alumno === alumno.id_alumno)
        .map((i) => {
          const materia = materias.find((m) => m.id_materia === i.id_materia);
          const celdas = HITOS.map((h) => {
            const registro = progreso.find(
              (p) => p.id_alumno === i.id_alumno && p.id_materia === i.id_materia && p.hito === h
            );
            return {
              cumplio: !!registro?.cumplio,
              id: registro?.id_progreso ?? null,
              nota: registro?.calificacion ?? null,
              fecha_entrega: registro?.fecha_entrega ?? null,
              comentario: registro?.comentario ?? null,
              sincronizado_en: registro?.sincronizado_en ?? null,
              hito: h,
              id_alumno: i.id_alumno,
              id_materia: i.id_materia,
            };
          });
          return { id_alumno: i.id_alumno, id_materia: i.id_materia, materiaNombre: nombreMateriaSeguro(materia?.nombre), celdas };
        });

      // alumno en riesgo: alguna materia con calificacion global < 70
      const enRiesgo = inscripciones.some(
        (i) =>
          i.id_alumno === alumno.id_alumno &&
          globalEnRiesgo(
            notasMateria?.find(
              (n) => n.id_alumno === i.id_alumno && n.id_materia === i.id_materia
            )?.calificacion_global
          )
      );

      return { alumno, filas, enRiesgo };
    });
  }, [alumnos, materias, inscripciones, progreso, notasMateria]);

  const sincronizar = async () => {
    setSincronizando(true);
    setReporte(null);
    try {
      const r = await syncCanvas();
      setReporte(r);
      await onActualizar();
      setExito(
        `Canvas: ${r.hitos_marcados} hitos marcados, ${r.calificaciones} calificaciones.` +
          ((r.materias_creadas ?? 0) > 0 ? ` ${r.materias_creadas} materias nuevas.` : "") +
          ((r.inscripciones_creadas ?? 0) > 0
            ? ` ${r.inscripciones_creadas} inscripciones nuevas.`
            : "")
      );
    } catch (err) {
      setReporte({ errores: [{ alumno: "Sincronizacion", error: err.message }] });
    } finally {
      setSincronizando(false);
    }
  };

  const confirmarEliminacion = async () => {
    if (!eliminando) return;
    setGuardandoEliminacion(true);
    try {
      await deleteProgreso(eliminando.id);
      await onActualizar();
      setExito("Registro eliminado correctamente.");
      setEliminando(null);
    } catch (err) {
      console.error("Error al eliminar:", err);
    } finally {
      setGuardandoEliminacion(false);
    }
  };

  const confirmarRegistro = async () => {
    if (!registrando) return;
    setGuardandoRegistro(true);
    try {
      await onRegistrar(registrando.id_alumno, registrando.id_materia, registrando.hito);
      setExito("Hito registrado correctamente.");
      setRegistrando(null);
    } catch (err) {
      console.error("Error al registrar:", err);
    } finally {
      setGuardandoRegistro(false);
    }
  };

  const descargarMatrizPDF = () => {
    if (grupos.length === 0) return;
    generarPDFMatriz({ grupos, hitos: HITOS });
  };

  const descargarMatrizExcel = () => {
    if (grupos.length === 0) return;
    generarExcelMatriz({ grupos, hitos: HITOS });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-100">Matriz general</h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Cruce consolidado de alumnos, materias y hitos a lo largo del ciclo escolar.
          </p>
        </div>
        {grupos.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {!soloLectura && (
              <button
                type="button"
                onClick={sincronizar}
                disabled={sincronizando}
                className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-300 dark:disabled:bg-blue-500/40"
                title="Entrar a Canvas y revisar entregas/calificaciones"
              >
                {sincronizando ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                {sincronizando ? "Sincronizando..." : "Sincronizar"}
              </button>
            )}
            <button
              type="button"
              onClick={descargarMatrizPDF}
              className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              <Download className="h-3.5 w-3.5" />
              PDF
            </button>
            <button
              type="button"
              onClick={descargarMatrizExcel}
              className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </button>
          </div>
        )}
      </div>

      {reporte && <ReporteSync reporte={reporte} onCerrar={() => setReporte(null)} />}

      <div
        className="max-h-[70vh] overflow-auto rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm"
      >
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 top-0 z-30 w-36 border-b border-r border-gray-100 dark:border-gray-800 lg:w-44 bg-gray-50 dark:bg-gray-950 px-2 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400 shadow-[inset_-1px_0_0_#f3f4f6,0_2px_4px_rgba(0,0,0,0.06)] lg:px-3 lg:py-3 dark:shadow-[inset_-1px_0_0_#1f2937,0_2px_4px_rgba(0,0,0,0.4)]">
                Alumno / Materia
              </th>
              {HITOS.map((h) => (
                <th
                  key={h}
                  className="sticky top-0 z-20 border-b border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 px-1.5 py-2.5 text-center text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400 shadow-[0_2px_4px_rgba(0,0,0,0.06)] lg:px-2 lg:py-3 lg:text-xs"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grupos.map((grupo, grupoIdx) => {
              const bg = grupo.enRiesgo
                ? "bg-red-50 dark:bg-red-500/10"
                : grupoIdx % 2 === 0
                  ? "bg-white dark:bg-gray-900"
                  : "bg-blue-50/40 dark:bg-blue-500/10";
              const bgHeader = grupo.enRiesgo ? "bg-red-100 dark:bg-red-500/15" : "bg-gray-50 dark:bg-gray-950";
              const textoHeader = grupo.enRiesgo ? "text-red-800 dark:text-red-200" : "text-gray-900 dark:text-gray-100";
              return (
                <Fragment key={grupo.alumno.id_alumno}>
                  <tr>
                    <td
                      colSpan={HITOS.length + 1}
                      className={`sticky left-0 z-10 border-b border-gray-100 dark:border-gray-800 px-3 py-2 text-xs font-semibold lg:px-4 lg:py-2.5 lg:text-sm ${bgHeader} ${textoHeader}`}
                    >
                      {grupo.alumno.nombre}{" "}
                      <span className="font-normal text-gray-400">cuenta {grupo.alumno.cuenta}</span>
                    </td>
                  </tr>
                  {grupo.filas.map((fila) => (
                    <tr key={`${fila.id_alumno}-${fila.id_materia}`} className={`${bg} hover:brightness-95`}>
                      <td className={`sticky left-0 z-10 border-b border-r border-gray-100 dark:border-gray-800 px-2 py-2 pl-3 text-xs text-gray-600 dark:text-gray-300 lg:px-3 lg:pl-4 lg:text-sm ${bg}`}>
                        {fila.materiaNombre}
                      </td>
                      {fila.celdas.map((celda, cIdx) => (
                        <td key={cIdx} className={`border-b border-gray-100 dark:border-gray-800 px-1.5 py-2 text-center lg:px-2 ${bg}`}>
                          <Indicador
                            entregado={celda.cumplio}
                            nota={celda.nota}
                            fechaEntrega={celda.fecha_entrega}
                            comentario={celda.comentario}
                            sincronizado={celda.sincronizado_en}
                            entrega={{
                              idAlumno: celda.id_alumno,
                              idMateria: celda.id_materia,
                              hito: celda.hito,
                              titulo: `${grupo.alumno.nombre} · ${fila.materiaNombre} · Hito ${celda.hito}`,
                            }}
                            onVerEntrega={setPrevia}
                            onClick={
                              soloLectura
                                ? undefined
                                : celda.cumplio
                                  ? () =>
                                      setEliminando({
                                        id: celda.id,
                                        alumno: grupo.alumno.nombre,
                                        materia: fila.materiaNombre,
                                        hito: celda.hito,
                                      })
                                  : () =>
                                      setRegistrando({
                                        id_alumno: celda.id_alumno,
                                        id_materia: celda.id_materia,
                                        alumno: grupo.alumno.nombre,
                                        materia: fila.materiaNombre,
                                        hito: celda.hito,
                                      })
                            }
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-6 text-xs text-gray-500 dark:text-gray-400">
        <span className="flex items-center gap-2">
          <Indicador entregado={true} /> Hito entregado
        </span>
        <span className="flex items-center gap-2">
          <Indicador entregado={false} /> Hito pendiente
        </span>
        <span className="flex items-center gap-2">
          <span className="h-4 w-4 rounded bg-red-100 dark:bg-red-500/15" /> Alumno en riesgo (global &lt; 70)
        </span>
      </div>

      {eliminando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Eliminar registro</h3>
              <button
                type="button"
                onClick={() => setEliminando(null)}
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Alumno</span>
                <span className="font-medium text-gray-900 dark:text-gray-100">{eliminando.alumno}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Materia</span>
                <span className="font-medium text-gray-900 dark:text-gray-100">{eliminando.materia}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Hito</span>
                <span className="font-medium text-gray-900 dark:text-gray-100">{eliminando.hito}</span>
              </div>
            </div>
            <p className="mt-4 text-xs text-gray-400">Esta accion no se puede deshacer.</p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEliminando(null)}
                className="rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarEliminacion}
                disabled={guardandoEliminacion}
                className="inline-flex items-center gap-2 rounded-full bg-red-600 px-5 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-gray-200 dark:disabled:bg-gray-700 disabled:text-gray-400 dark:disabled:text-gray-500"
              >
                {guardandoEliminacion ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <X className="h-4 w-4" />
                )}
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {registrando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Registrar hito</h3>
              <button
                type="button"
                onClick={() => setRegistrando(null)}
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Alumno</span>
                <span className="font-medium text-gray-900 dark:text-gray-100">{registrando.alumno}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Materia</span>
                <span className="font-medium text-gray-900 dark:text-gray-100">{registrando.materia}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Hito</span>
                <span className="font-medium text-gray-900 dark:text-gray-100">{registrando.hito}</span>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setRegistrando(null)}
                className="rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarRegistro}
                disabled={guardandoRegistro}
                className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-200 dark:disabled:bg-gray-700 disabled:text-gray-400 dark:disabled:text-gray-500"
              >
                {guardandoRegistro ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                Registrar
              </button>
            </div>
          </div>
        </div>
      )}

      {previa && <ModalVistaPrevia entrega={previa} onCerrar={() => setPrevia(null)} />}

      <Toast mensaje={exito} onclose={() => setExito(null)} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Vista 5: Horario escolar                                           */
/* ------------------------------------------------------------------ */

const COLORES_MATERIA = {
  "plataforma": { punto: "#3b82f6", texto: "#1d4ed8" },
  "biología": { punto: "#22c55e", texto: "#15803d" },
  "taller optativo": { punto: "#a855f7", texto: "#7c3aed" },
  "taller optativo - música": { punto: "#ec4899", texto: "#be185d" },
  "música ensamble": { punto: "#f43f5e", texto: "#be123c" },
  "pintura": { punto: "#f59e0b", texto: "#b45309" },
};

const PALETA_FALLA = [
  { punto: "#06b6d4", texto: "#0e7490" },
  { punto: "#8b5cf6", texto: "#6d28d9" },
  { punto: "#10b981", texto: "#047857" },
  { punto: "#f97316", texto: "#c2410c" },
  { punto: "#64748b", texto: "#475569" },
];

function colorParaMateria(nombre) {
  if (!nombre || nombre === "—" || nombre === "AUSENTE") {
    return { punto: "#d1d5db", texto: "#9ca3af" };
  }
  const clave = nombre.toLowerCase().trim();
  if (COLORES_MATERIA[clave]) return COLORES_MATERIA[clave];
  for (const [k, v] of Object.entries(COLORES_MATERIA)) {
    if (clave.includes(k) || k.includes(clave)) return v;
  }
  let hash = 0;
  for (let i = 0; i < clave.length; i++) hash = (hash * 31 + clave.charCodeAt(i)) | 0;
  return PALETA_FALLA[Math.abs(hash) % PALETA_FALLA.length];
}

const COLORES_GRUPO_C = {
  "ingles": { punto: "#2563eb", texto: "#1d4ed8" },
  "español": { punto: "#22c55e", texto: "#15803d" },
  "biología": { punto: "#14b8a6", texto: "#0f766e" },
  "química": { punto: "#0d9488", texto: "#115e59" },
  "historia": { punto: "#ef4444", texto: "#b91c1c" },
  "matemáticas": { punto: "#f59e0b", texto: "#b45309" },
  "física": { punto: "#f97316", texto: "#c2410c" },
  "geografía": { punto: "#06b6d4", texto: "#0e7490" },
  "proyecto": { punto: "#be185d", texto: "#9d174d" },
  "academia": { punto: "#92400e", texto: "#78350f" },
  "deportes": { punto: "#64748b", texto: "#475569" },
  "lunch/recreo": { punto: "#9ca3af", texto: "#6b7280" },
};

function normalizarMateria(nombre) {
  return nombre
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function colorParaMateriaGrupoC(nombre) {
  const clave = nombre ? normalizarMateria(nombre) : "";
  if (!clave) return { punto: "#d1d5db", texto: "#9ca3af" };
  for (const [k, v] of Object.entries(COLORES_GRUPO_C)) {
    const claveColor = normalizarMateria(k);
    if (clave === claveColor || clave.includes(claveColor)) return v;
  }
  let hash = 0;
  for (let i = 0; i < clave.length; i++) hash = (hash * 31 + clave.charCodeAt(i)) | 0;
  return PALETA_FALLA[Math.abs(hash) % PALETA_FALLA.length];
}

function NotificacionCambioClase({ notificacion, onCerrar }) {
  const [animState, setAnimState] = useState("entering");

  useEffect(() => {
    if (!notificacion) {
      setAnimState("entering");
      return;
    }
    setAnimState("entering");
    const t1 = setTimeout(() => setAnimState("visible"), 50);
    return () => clearTimeout(t1);
  }, [notificacion]);

  useEffect(() => {
    if (!notificacion || animState !== "visible") return;
    const t = setTimeout(() => {
      setAnimState("exiting");
      setTimeout(onCerrar, 350);
    }, 4000);
    return () => clearTimeout(t);
  }, [notificacion, animState, onCerrar]);

  if (!notificacion && animState !== "exiting") return null;

  return (
    <div className={`fixed left-3 right-3 top-3 z-[60] sm:left-1/2 sm:right-auto sm:top-4 sm:-translate-x-1/2 ${animState === "entering" ? "notify-enter" : animState === "exiting" ? "notify-exit" : ""}`}>
      <div className="flex w-full max-w-[calc(100vw-1.5rem)] items-center gap-3.5 rounded-[20px] border border-white/40 bg-white/70 dark:bg-gray-900/70 px-4 py-3.5 sm:w-auto sm:max-w-md sm:px-5 shadow-[0_8px_40px_rgba(0,0,0,0.16)] backdrop-blur-2xl">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10">
          <Calendar className="h-5 w-5 text-blue-600 dark:text-blue-400" />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
            Horario escolar
          </p>
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            {notificacion?.titulo}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {notificacion?.mensaje}
          </p>
        </div>
      </div>
    </div>
  );
}

function VistaHorario({ soloLectura = false }) {
  const [horario, setHorario] = useState(HORARIO_DEFAULT);
  const [cargandoHorario, setCargandoHorario] = useState(true);
  const [editando, setEditando] = useState(false);
  const [celdaEditando, setCeldaEditando] = useState(null);
  const [valorCelda, setValorCelda] = useState("");
  const [exito, setExito] = useState(null);
  const [ahora, setAhora] = useState(() => new Date());
  const [permisoNotif, setPermisoNotif] = useState(
    typeof Notification !== "undefined" ? Notification.permission : "denied"
  );

  useEffect(() => {
    cargarHorario().then((data) => {
      setHorario(data);
      setCargandoHorario(false);
    });
  }, []);

  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const estado = useMemo(() => obtenerEstadoActual(), [ahora]);

  const materiaActual = obtenerMateriaActual(horario, estado);

  const pedirPermisoNotif = async () => {
    if (typeof Notification === "undefined") return;
    const perm = await Notification.requestPermission();
    setPermisoNotif(perm);
  };

  const iniciarEdicion = (bloqueIdx, diaIdx) => {
    if (!editando) return;
    setCeldaEditando({ bloqueIdx, diaIdx });
    setValorCelda(horario.grid[bloqueIdx]?.[diaIdx] || "");
  };

  const confirmarCelda = () => {
    if (celdaEditando) {
      const nuevoGrid = horario.grid.map((fila) => [...fila]);
      nuevoGrid[celdaEditando.bloqueIdx][celdaEditando.diaIdx] = valorCelda;
      setHorario({ ...horario, grid: nuevoGrid });
      setCeldaEditando(null);
    }
  };

  const cancelarCelda = () => {
    setCeldaEditando(null);
    setValorCelda("");
  };

  const guardar = async () => {
    await guardarHorario(horario);
    setEditando(false);
    setCeldaEditando(null);
    setExito("Horario guardado correctamente.");
  };

  const restaurar = async () => {
    const def = await restaurarHorario();
    setHorario(def);
    setCeldaEditando(null);
    setExito("Horario restaurado al original.");
  };

  const descargarHorarioPDF = () => {
    generarPDFHorario({ grid: horario.grid, dias: DIAS, bloques: BLOQUES });
  };

  const progresoPct =
    estado.tipo === "enClase"
      ? Math.round(((estado.minutosTotales - estado.minutosRestantes) / estado.minutosTotales) * 100)
      : 0;

  const esFinde = estado.tipo === "finde";
  const reloj = ahora.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  const diaNombre = estado.diaIdx >= 0 ? DIAS[estado.diaIdx] : "FIN DE SEMANA";

  const tituloActividad =
    estado.tipo === "enClase"
      ? materiaActual || "Sin actividad"
      : estado.tipo === "espera"
        ? "Receso"
        : estado.tipo === "terminado"
          ? "Jornada terminada"
          : "Fin de semana";

  const subtituloActividad =
    estado.tipo === "enClase" && estado.diaIdx >= 0 && estado.bloqueIdx >= 0
      ? `${DIAS[estado.diaIdx]} · ${BLOQUES[estado.bloqueIdx].inicio} – ${BLOQUES[estado.bloqueIdx].fin}`
      : estado.tipo === "espera" && estado.diaIdx >= 0 && estado.bloqueIdx >= 0
        ? `${DIAS[estado.diaIdx]} · Siguiente: ${horario.grid[estado.bloqueIdx]?.[estado.diaIdx] || "—"} (${BLOQUES[estado.bloqueIdx].inicio})`
        : estado.tipo === "terminado" && estado.siguienteDia >= 0
          ? `Mañana ${DIAS[estado.siguienteDia]} · ${horario.grid[0]?.[estado.siguienteDia] || "—"}`
          : diaNombre;

  if (cargandoHorario) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-100">
            <Calendar className="h-5 w-5 text-gray-400" />
            Horario escolar
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Horario semanal del ciclo escolar en curso. Los cambios se sincronizan con todos los dispositivos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={descargarHorarioPDF}
            className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
          >
            <Download className="h-3.5 w-3.5" />
            PDF
          </button>
          {permisoNotif !== "granted" && permisoNotif !== "denied" && (
            <button
              type="button"
              onClick={pedirPermisoNotif}
              className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 dark:bg-gray-800 px-4 py-2 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
            >
              <Bell className="h-3.5 w-3.5" />
              Activar notificaciones
            </button>
          )}
          {permisoNotif === "granted" && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 dark:bg-green-500/10 px-3 py-1.5 text-xs font-medium text-green-700 dark:text-green-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Notificaciones activas
            </span>
          )}
          {permisoNotif === "denied" && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-50 dark:bg-gray-950 px-3 py-1.5 text-xs font-medium text-gray-400">
              <Bell className="h-3.5 w-3.5" />
              Notificaciones bloqueadas
            </span>
          )}
        </div>
      </div>

      {/* Card: en curso ahora */}
      <div className="overflow-hidden rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm">
        <div className="bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 px-4 py-4 text-white lg:px-6 lg:py-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-widest text-gray-400">En curso ahora</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight">{tituloActividad}</p>
              <p className="mt-1 text-sm text-gray-400">{subtituloActividad}</p>
            </div>
            {!esFinde && (
              <div className="text-right">
                <p className="text-2xl font-bold tabular-nums tracking-tight lg:text-3xl">{reloj}</p>
                <p className="text-xs text-gray-400">{diaNombre}</p>
              </div>
            )}
          </div>

          {estado.tipo === "enClase" && (
            <div className="mt-5">
              <div className="flex items-center justify-between text-xs text-gray-400 mb-1.5">
                <span>Progreso de la clase</span>
                <span>{estado.minutosRestantes} min restantes</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-400 to-blue-500 transition-all duration-1000"
                  style={{ width: `${progresoPct}%` }}
                />
              </div>
            </div>
          )}

          {estado.tipo === "espera" && (
            <div className="mt-4 text-sm text-gray-400">
              Siguiente clase en{" "}
              <span className="font-semibold text-white">
                {estado.minutosParaSiguiente} min
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Grid del horario */}
      <div className="overflow-hidden rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 px-6 py-4">
          <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Vista semanal</p>
          <div className="flex flex-wrap gap-2">
            {editando ? (
              <>
                <button
                  type="button"
                  onClick={restaurar}
                  className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3.5 py-1.5 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restaurar
                </button>
                <button
                  type="button"
                  onClick={guardar}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gray-900 dark:bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-gray-800 dark:hover:bg-blue-500"
                >
                  <Save className="h-3.5 w-3.5" />
                  Guardar
                </button>
              </>
            ) : (
              !soloLectura && (
                <button
                  type="button"
                  onClick={() => setEditando(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 dark:bg-gray-800 px-4 py-1.5 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Editar
                </button>
              )
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 text-left text-gray-500 dark:text-gray-400">
                <th className="px-3 py-3 text-xs font-medium uppercase tracking-wide lg:px-5">Hora</th>
                {DIAS.map((d) => (
                  <th
                    key={d}
                    className={`px-3 py-3 text-xs font-medium uppercase tracking-wide lg:px-5 ${
                      estado.diaIdx === DIAS.indexOf(d) ? "bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300" : ""
                    }`}
                  >
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {BLOQUES.map((bloque, bIdx) => (
                <tr
                  key={bloque.inicio}
                  className={bIdx % 2 === 0 ? "bg-white dark:bg-gray-900" : "bg-gray-50/50 dark:bg-gray-800/40"}
                >
                  <td className="whitespace-nowrap px-3 py-3.5 text-xs font-medium lg:px-5 text-gray-500 dark:text-gray-400">
                    {bloque.inicio} – {bloque.fin}
                  </td>
                  {DIAS.map((d, dIdx) => {
                    const esActual = estado.tipo === "enClase" && estado.bloqueIdx === bIdx && estado.diaIdx === dIdx;
                    const valor = horario.grid[bIdx]?.[dIdx] || "";
                    const esAusente = valor === "AUSENTE";
                    const editandoEsta = celdaEditando?.bloqueIdx === bIdx && celdaEditando?.diaIdx === dIdx;
                    const color = colorParaMateria(valor);

                    return (
                      <td
                        key={d}
                        onClick={() => iniciarEdicion(bIdx, dIdx)}
                        className={`px-3 py-3.5 text-sm lg:px-5 ${
                          editando ? "cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-500/10" : ""
                        } ${esActual ? "bg-blue-50/60 dark:bg-blue-500/15 ring-1 ring-inset ring-blue-200 dark:ring-blue-500/30" : ""}`}
                      >
                        {editandoEsta ? (
                          <input
                            type="text"
                            value={valorCelda}
                            onChange={(e) => setValorCelda(e.target.value)}
                            onBlur={confirmarCelda}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") confirmarCelda();
                              if (e.key === "Escape") cancelarCelda();
                            }}
                            autoFocus
                            className="w-full rounded-lg border border-blue-300 dark:border-blue-700 bg-white dark:bg-gray-900 px-2 py-1 text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-500/30"
                          />
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1.5 ${esAusente ? "" : "font-medium texto-materia"}`}
                            style={{
                              "--materia-texto": color.texto,
                              "--materia-punto": color.punto,
                            }}
                          >
                            {!esAusente && valor && (
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: color.punto }}
                              />
                            )}
                            {esAusente ? (
                              <span className="text-gray-300 dark:text-gray-500">{valor || "—"}</span>
                            ) : (
                              <>
                                {valor || "—"}
                                {esActual && (
                                  <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-blue-500 animate-pulse" />
                                )}
                              </>
                            )}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {editando && (
          <div className="border-t border-gray-100 dark:border-gray-800 px-6 py-3 text-xs text-gray-400">
            Haz clic en cualquier celda para editar el nombre de la materia. Enter para confirmar, Esc para cancelar.
          </div>
        )}
      </div>

      <Toast mensaje={exito} onclose={() => setExito(null)} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Grupo C: Horario del grupo                                        */
/* ------------------------------------------------------------------ */

function GrupoCHorario({ puedeEditar = false }) {
  const [horario, setHorario] = useState(HORARIO_GRUPO_C_DEFAULT);
  const [cargandoHorario, setCargandoHorario] = useState(true);
  const [editando, setEditando] = useState(false);
  const [celdaEditando, setCeldaEditando] = useState(null);
  const [valorCelda, setValorCelda] = useState("");
  const [exito, setExito] = useState(null);
  const [ahora, setAhora] = useState(() => new Date());

  useEffect(() => {
    cargarHorarioGrupoC().then((data) => {
      setHorario(data);
      setCargandoHorario(false);
    });
  }, []);

  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const estado = useMemo(() => obtenerEstadoActual(BLOQUES_GRUPO_C), [ahora]);
  const materiaActual = obtenerMateriaActual(horario, estado);

  const iniciarEdicion = (bloqueIdx, diaIdx) => {
    if (!editando) return;
    setCeldaEditando({ bloqueIdx, diaIdx });
    setValorCelda(horario.grid[bloqueIdx]?.[diaIdx] || "");
  };

  const confirmarCelda = () => {
    if (celdaEditando) {
      const nuevoGrid = horario.grid.map((fila) => [...fila]);
      nuevoGrid[celdaEditando.bloqueIdx][celdaEditando.diaIdx] = valorCelda;
      setHorario({ ...horario, grid: nuevoGrid });
      setCeldaEditando(null);
    }
  };

  const cancelarCelda = () => {
    setCeldaEditando(null);
    setValorCelda("");
  };

  const guardar = async () => {
    try {
      await guardarHorarioGrupoC(horario);
      setEditando(false);
      setCeldaEditando(null);
      setExito("Horario guardado correctamente.");
    } catch (err) {
      setExito(err.message);
    }
  };

  const restaurar = async () => {
    try {
      const def = await restaurarHorarioGrupoC();
      setHorario(def);
      setCeldaEditando(null);
      setExito("Horario restaurado al original.");
    } catch (err) {
      setExito(err.message);
    }
  };

  const descargarHorarioPDF = () => {
    generarPDFHorario({ grid: horario.grid, dias: DIAS, bloques: BLOQUES_GRUPO_C });
  };

  const progresoPct =
    estado.tipo === "enClase"
      ? Math.round(((estado.minutosTotales - estado.minutosRestantes) / estado.minutosTotales) * 100)
      : 0;

  const esFinde = estado.tipo === "finde";
  const reloj = ahora.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  const diaNombre = estado.diaIdx >= 0 ? DIAS[estado.diaIdx] : "FIN DE SEMANA";

  const tituloActividad =
    estado.tipo === "enClase"
      ? materiaActual || "Sin actividad"
      : estado.tipo === "espera"
        ? "Receso"
        : estado.tipo === "terminado"
          ? "Jornada terminada"
          : "Fin de semana";

  const subtituloActividad =
    estado.tipo === "enClase" && estado.diaIdx >= 0 && estado.bloqueIdx >= 0
      ? `${DIAS[estado.diaIdx]} · ${BLOQUES_GRUPO_C[estado.bloqueIdx].inicio} – ${BLOQUES_GRUPO_C[estado.bloqueIdx].fin}`
      : estado.tipo === "espera" && estado.diaIdx >= 0 && estado.bloqueIdx >= 0
        ? `${DIAS[estado.diaIdx]} · Siguiente: ${horario.grid[estado.bloqueIdx]?.[estado.diaIdx] || "—"} (${BLOQUES_GRUPO_C[estado.bloqueIdx].inicio})`
        : estado.tipo === "terminado" && estado.siguienteDia >= 0
          ? `Mañana ${DIAS[estado.siguienteDia]} · ${horario.grid[0]?.[estado.siguienteDia] || "—"}`
          : diaNombre;

  if (cargandoHorario) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold tracking-tight text-gray-900 dark:text-gray-100">
            <Calendar className="h-4 w-4 text-gray-400" />
            Horario · Grupo C
          </h3>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Horario semanal del Grupo C. Los cambios se sincronizan con todos los dispositivos.
          </p>
        </div>
        <button
          type="button"
          onClick={descargarHorarioPDF}
          className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          <Download className="h-3.5 w-3.5" />
          PDF
        </button>
      </div>

      {/* Card: en curso ahora */}
      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <div className="bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 px-4 py-4 text-white lg:px-6 lg:py-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-widest text-gray-400">En curso ahora</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight">{tituloActividad}</p>
              <p className="mt-1 text-sm text-gray-400">{subtituloActividad}</p>
            </div>
            {!esFinde && (
              <div className="text-right">
                <p className="text-2xl font-bold tabular-nums tracking-tight lg:text-3xl">{reloj}</p>
                <p className="text-xs text-gray-400">{diaNombre}</p>
              </div>
            )}
          </div>

          {estado.tipo === "enClase" && (
            <div className="mt-5">
              <div className="mb-1.5 flex items-center justify-between text-xs text-gray-400">
                <span>Progreso de la clase</span>
                <span>{estado.minutosRestantes} min restantes</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-400 to-blue-500 transition-all duration-1000"
                  style={{ width: `${progresoPct}%` }}
                />
              </div>
            </div>
          )}

          {estado.tipo === "espera" && (
            <div className="mt-4 text-sm text-gray-400">
              Siguiente clase en{" "}
              <span className="font-semibold text-white">{estado.minutosParaSiguiente} min</span>
            </div>
          )}
        </div>
      </div>

      {/* Grid del horario */}
      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 dark:border-gray-800">
          <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Vista semanal</p>
          <div className="flex flex-wrap gap-2">
            {editando ? (
              <>
                <button
                  type="button"
                  onClick={restaurar}
                  className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restaurar
                </button>
                <button
                  type="button"
                  onClick={guardar}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gray-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-gray-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  <Save className="h-3.5 w-3.5" />
                  Guardar
                </button>
              </>
            ) : (
              puedeEditar && (
                <button
                  type="button"
                  onClick={() => setEditando(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-4 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Editar
                </button>
              )
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50 text-left text-gray-500 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-400">
                <th className="px-3 py-3 text-xs font-medium uppercase tracking-wide lg:px-5">Hora</th>
                {DIAS.map((d) => (
                  <th
                    key={d}
                    className={`px-3 py-3 text-xs font-medium uppercase tracking-wide lg:px-5 ${
                      estado.diaIdx === DIAS.indexOf(d) ? "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300" : ""
                    }`}
                  >
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {BLOQUES_GRUPO_C.map((bloque, bIdx) => (
                <tr
                  key={bloque.inicio}
                  className={bIdx % 2 === 0 ? "bg-white dark:bg-gray-900" : "bg-gray-50/50 dark:bg-gray-800/40"}
                >
                  <td className="whitespace-nowrap px-3 py-3.5 text-xs font-medium text-gray-500 dark:text-gray-400 lg:px-5">
                    {bloque.inicio} – {bloque.fin}
                  </td>
                  {DIAS.map((d, dIdx) => {
                    const esActual = estado.tipo === "enClase" && estado.bloqueIdx === bIdx && estado.diaIdx === dIdx;
                    const valor = horario.grid[bIdx]?.[dIdx] || "";
                    const editandoEsta = celdaEditando?.bloqueIdx === bIdx && celdaEditando?.diaIdx === dIdx;
                    const color = colorParaMateriaGrupoC(valor);

                    return (
                      <td
                        key={d}
                        onClick={() => iniciarEdicion(bIdx, dIdx)}
                        className={`px-3 py-3.5 text-sm lg:px-5 ${
                          editando ? "cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-500/10" : ""
                        } ${esActual ? "bg-blue-50/60 ring-1 ring-inset ring-blue-200 dark:bg-blue-500/15 dark:ring-blue-500/30" : ""}`}
                      >
                        {editandoEsta ? (
                          <input
                            type="text"
                            value={valorCelda}
                            onChange={(e) => setValorCelda(e.target.value)}
                            onBlur={confirmarCelda}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") confirmarCelda();
                              if (e.key === "Escape") cancelarCelda();
                            }}
                            autoFocus
                            className="w-full rounded-lg border border-blue-300 bg-white px-2 py-1 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-200 dark:border-blue-700 dark:bg-gray-900 dark:text-gray-100 dark:focus:ring-blue-500/30"
                          />
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1.5 ${valor ? "font-medium texto-materia" : "text-gray-300 dark:text-gray-500"}`}
                            style={{
                              "--materia-texto": color.texto,
                              "--materia-punto": color.punto,
                            }}
                          >
                            {valor && (
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: color.punto }}
                              />
                            )}
                            {valor || "—"}
                            {esActual && (
                              <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-blue-500 animate-pulse" />
                            )}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {editando && (
          <div className="border-t border-gray-100 px-6 py-3 text-xs text-gray-400 dark:border-gray-800">
            Haz clic en cualquier celda para editar la materia. Enter para confirmar, Esc para cancelar.
          </div>
        )}
      </div>

      <Toast mensaje={exito} onclose={() => setExito(null)} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Grupo C: conteo de paginas de libros de texto                      */
/* ------------------------------------------------------------------ */

function ContadorPaginas({ cantidad, onSumar, onRestar, puedeEditar, etiqueta }) {
  if (!puedeEditar) {
    return <span className="text-lg font-semibold tabular-nums text-gray-900 dark:text-gray-100">{cantidad}</span>;
  }
  const base =
    "flex h-10 w-10 items-center justify-center rounded-full border text-gray-600 transition-colors disabled:cursor-not-allowed disabled:opacity-40 dark:text-gray-300";
  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={onRestar}
        disabled={cantidad <= 0}
        aria-label={`Restar una pagina a ${etiqueta}`}
        className={`${base} border-gray-200 bg-white hover:bg-gray-50 hover:text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:hover:bg-gray-700 dark:hover:text-white`}
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className="min-w-9 text-center text-lg font-semibold tabular-nums text-gray-900 dark:text-gray-100">
        {cantidad}
      </span>
      <button
        type="button"
        onClick={onSumar}
        aria-label={`Sumar una pagina a ${etiqueta}`}
        className={`${base} border-blue-100 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300 dark:hover:bg-blue-500/20`}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

function formatearFechaComentario(valor) {
  if (!valor) return "";
  return new Date(valor).toLocaleString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function GrupoCComentariosMateria({
  alumno,
  materia,
  comentarios,
  cargando,
  error,
  puedeEditar,
  marcaPagina,
  onCrear,
  onEliminar,
}) {
  const [mostrandoForm, setMostrandoForm] = useState(false);
  const [pagina, setPagina] = useState("");
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState(null);
  const [confirmando, setConfirmando] = useState(null);
  const [borrando, setBorrando] = useState(null);

  useEffect(() => {
    if (!marcaPagina) return;
    setPagina(String(marcaPagina.pagina));
    setErrorForm(null);
    if (puedeEditar) setMostrandoForm(true);
  }, [marcaPagina, puedeEditar]);

  const porPagina = new Map();
  for (const comentario of comentarios) {
    if (!porPagina.has(comentario.pagina)) porPagina.set(comentario.pagina, []);
    porPagina.get(comentario.pagina).push(comentario);
  }
  const paginasOrdenadas = [...porPagina.keys()].sort((a, b) => a - b);

  const enviar = async (e) => {
    e.preventDefault();
    const paginaNumero = Number(pagina);
    if (!Number.isInteger(paginaNumero) || paginaNumero < 1) {
      setErrorForm("Indica una página válida.");
      return;
    }
    if (!texto.trim()) {
      setErrorForm("Escribe un comentario.");
      return;
    }
    setEnviando(true);
    setErrorForm(null);
    try {
      await onCrear({
        id_alumno_c: alumno.id_alumno_c,
        id_materia_c: materia.id_materia_c,
        pagina: paginaNumero,
        comentario: texto.trim(),
      });
      setTexto("");
      setPagina("");
      setMostrandoForm(false);
    } catch (err) {
      setErrorForm(err.message);
    } finally {
      setEnviando(false);
    }
  };

  const borrar = async (idComentario) => {
    setBorrando(idComentario);
    setErrorForm(null);
    try {
      await onEliminar(idComentario);
      setConfirmando(null);
    } catch (err) {
      setErrorForm(err.message);
    } finally {
      setBorrando(null);
    }
  };

  const campo =
    "w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:focus:ring-blue-500/25";

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400">
          <MessageSquare className="h-3.5 w-3.5 text-blue-500 dark:text-blue-400" />
          Comentarios de {nombreMateriaSeguro(materia.nombre)}
        </span>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-gray-400">
            {comentarios.length} {comentarios.length === 1 ? "comentario" : "comentarios"}
          </span>
          {puedeEditar && (
            <button
              type="button"
              onClick={() => {
                setMostrandoForm((valor) => !valor);
                setErrorForm(null);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              {mostrandoForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {mostrandoForm ? "Cerrar" : "Agregar comentario"}
            </button>
          )}
        </div>
      </div>

      {mostrandoForm && puedeEditar && (
        <form
          onSubmit={enviar}
          className="mt-3 rounded-xl border border-blue-100 bg-blue-50/40 p-3 dark:border-blue-500/30 dark:bg-blue-500/5"
        >
          <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] text-gray-500 dark:text-gray-400">
            <span className="rounded-full bg-blue-100 px-2.5 py-0.5 font-medium text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
              {nombreMateriaSeguro(materia.nombre)}
            </span>
            la materia queda fija; solo cambia la página
          </div>
          <div className="grid gap-3 sm:grid-cols-[120px_minmax(0,1fr)]">
            <label className="block text-xs font-medium text-gray-500 dark:text-gray-400">
              Página
              <input
                type="number"
                min="1"
                step="1"
                value={pagina}
                onChange={(e) => setPagina(e.target.value)}
                placeholder="Ej. 24"
                className={`${campo} mt-1`}
              />
            </label>
            <label className="block text-xs font-medium text-gray-500 dark:text-gray-400">
              Comentario
              <textarea
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                rows={2}
                maxLength={2000}
                placeholder="Qué observaste en esa página..."
                className={`${campo} mt-1 resize-y`}
              />
            </label>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-gray-400">Se guarda con tu usuario y la fecha.</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMostrandoForm(false)}
                className="rounded-full border border-gray-200 bg-white px-3.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={enviando || !pagina || !texto.trim()}
                className="inline-flex items-center gap-1.5 rounded-full bg-gray-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400 dark:bg-blue-600 dark:hover:bg-blue-500 dark:disabled:bg-gray-700 dark:disabled:text-gray-500"
              >
                {enviando ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Guardar
              </button>
            </div>
          </div>
          {errorForm && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{errorForm}</p>}
        </form>
      )}

      <div className="mt-3 space-y-2">
        {cargando ? (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-gray-200 px-4 py-5 text-xs text-gray-400 dark:border-gray-700">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Cargando comentarios...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-100 bg-red-50 px-3 py-2.5 text-xs text-red-600 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">
            {error}
            <span className="mt-1 block opacity-80">
              Verifica que el SQL de comentarios ya se haya ejecutado.
            </span>
          </div>
        ) : comentarios.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 px-4 py-5 text-center text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
            Sin comentarios en esta materia.
          </div>
        ) : (
          paginasOrdenadas.map((numeroPagina) => {
            const lista = porPagina.get(numeroPagina);
            const resaltada = marcaPagina?.pagina === numeroPagina;
            return (
              <div
                key={numeroPagina}
                className={`rounded-xl border p-3 ${
                  resaltada
                    ? "border-amber-300 bg-amber-50/70 ring-2 ring-amber-200 dark:border-amber-500/40 dark:bg-amber-500/10 dark:ring-amber-500/20"
                    : "border-gray-100 bg-gray-50/70 dark:border-gray-800 dark:bg-gray-950/50"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                    Pág. {numeroPagina}
                  </span>
                  <span className="text-[11px] text-gray-400">
                    {lista.length} {lista.length === 1 ? "comentario" : "comentarios"}
                  </span>
                </div>
                <ul className="mt-2 space-y-2">
                  {lista.map((comentario) => (
                    <li
                      key={comentario.id_comentario}
                      className="rounded-lg border border-gray-100 bg-white p-2.5 dark:border-gray-800 dark:bg-gray-900"
                    >
                      <p className="whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-300">
                        {comentario.comentario}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-400">
                        <span>
                          {comentario.autor} · {formatearFechaComentario(comentario.creado_en)}
                        </span>
                        {puedeEditar &&
                          (confirmando === comentario.id_comentario ? (
                            <span className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => borrar(comentario.id_comentario)}
                                disabled={borrando === comentario.id_comentario}
                                className="rounded-full bg-red-600 px-2.5 py-1 font-medium text-white hover:bg-red-700 disabled:opacity-50"
                              >
                                {borrando === comentario.id_comentario ? "Eliminando..." : "Eliminar"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmando(null)}
                                className="rounded-full border border-gray-200 bg-white px-2.5 py-1 font-medium text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
                              >
                                Cancelar
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmando(comentario.id_comentario)}
                              className="inline-flex items-center gap-1 rounded-full px-2 py-1 font-medium text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Eliminar
                            </button>
                          ))}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function GrupoCIndividual({
  alumno,
  materias,
  paginas,
  comentarios = [],
  cargandoComentarios = false,
  errorComentarios = null,
  puedeEditar,
  onAjustar,
  onAsignar,
  onCrearComentario,
  onEliminarComentario,
}) {
  const [materiaAbierta, setMateriaAbierta] = useState(null);
  const [marcaPagina, setMarcaPagina] = useState(null);
  const total = materias.reduce((suma, m) => suma + paginas(m.id_materia_c), 0);
  const comentariosVisibles = comentarios.filter((comentario) =>
    materias.some((materia) => materia.id_materia_c === comentario.id_materia_c)
  );
  const paginasMarcadas = (idMateriaC) => [
    ...new Set(
      comentariosVisibles
        .filter((comentario) => comentario.id_materia_c === idMateriaC)
        .map((comentario) => comentario.pagina)
    ),
  ].sort((a, b) => a - b);
  const comentariosDeMateria = (idMateriaC) =>
    comentariosVisibles.filter((comentario) => comentario.id_materia_c === idMateriaC);

  const alternarMateria = (idMateriaC) => {
    setMateriaAbierta((actual) => (actual === idMateriaC ? null : idMateriaC));
    setMarcaPagina(null);
  };
  const abrirConPagina = (idMateriaC, numeroPagina) => {
    setMateriaAbierta(idMateriaC);
    setMarcaPagina({ pagina: numeroPagina, en: Date.now() });
  };

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-100">{alumno.nombre}</h3>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {materias.length} {materias.length === 1 ? "materia" : "materias"} · {total} páginas completadas
          </p>
        </div>
        {puedeEditar && (
          <button
            type="button"
            onClick={onAsignar}
            className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            <BookOpen className="h-4 w-4" />
            Asignar materias
          </button>
        )}
      </div>

      {materias.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
          Este alumno no tiene materias asignadas.
          {puedeEditar && " Usa “Asignar materias” para comenzar."}
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-gray-100 dark:divide-gray-800">
          {materias.map((materia) => {
            const cantidad = paginas(materia.id_materia_c);
            const marcadas = paginasMarcadas(materia.id_materia_c);
            const comentariosMateria = comentariosDeMateria(materia.id_materia_c);
            const abierta = materiaAbierta === materia.id_materia_c;
            return (
              <li
                key={materia.id_materia_c}
                className={abierta ? "bg-blue-50/40 dark:bg-blue-500/5" : ""}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => alternarMateria(materia.id_materia_c)}
                      aria-expanded={abierta}
                      className="group flex items-center gap-2 text-left"
                    >
                      {abierta ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-blue-500 dark:text-blue-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-gray-300 group-hover:text-blue-500 dark:text-gray-600 dark:group-hover:text-blue-400" />
                      )}
                      <span className="text-sm font-medium text-gray-800 dark:text-gray-200">
                        {nombreMateriaSeguro(materia.nombre)}
                      </span>
                      {comentariosMateria.length > 0 && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                          {comentariosMateria.length}{" "}
                          {comentariosMateria.length === 1 ? "comentario" : "comentarios"}
                        </span>
                      )}
                    </button>
                    {marcadas.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1 pl-6">
                        {marcadas.map((numero) => (
                          <button
                            key={numero}
                            type="button"
                            onClick={() => abrirConPagina(materia.id_materia_c, numero)}
                            title={
                              puedeEditar
                                ? `Ver y comentar la página ${numero}`
                                : `Ver comentarios de la página ${numero}`
                            }
                            className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20"
                          >
                            Pág. {numero}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-400">páginas</span>
                    <ContadorPaginas
                      cantidad={cantidad}
                      etiqueta={`${materia.nombre} de ${alumno.nombre}`}
                      puedeEditar={puedeEditar}
                      onRestar={() => onAjustar(alumno.id_alumno_c, materia.id_materia_c, -1)}
                      onSumar={() => onAjustar(alumno.id_alumno_c, materia.id_materia_c, 1)}
                    />
                  </div>
                </div>
                {abierta && (
                  <div className="pb-4 pl-6 sm:pl-8">
                    <GrupoCComentariosMateria
                      alumno={alumno}
                      materia={materia}
                      comentarios={comentariosMateria}
                      cargando={cargandoComentarios}
                      error={errorComentarios}
                      puedeEditar={puedeEditar}
                      marcaPagina={marcaPagina}
                      onCrear={onCrearComentario}
                      onEliminar={onEliminarComentario}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function GrupoCTabla({ alumnos, materias, inscripciones, paginas, puedeEditar, onAjustar }) {
  const datos = alumnos.map((alumno) => {
    const asignadas = inscripciones
      .filter((i) => i.id_alumno_c === alumno.id_alumno_c)
      .map((i) => materias.find((m) => m.id_materia_c === i.id_materia_c))
      .filter(Boolean);
    const total = asignadas.reduce((suma, m) => suma + paginas(alumno.id_alumno_c, m.id_materia_c), 0);
    return { alumno, asignadas, total };
  });

  if (alumnos.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-4 py-10 text-center text-sm text-gray-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-400">
        Todavía no hay alumnos en Grupo C.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead>
          <tr className="border-b border-gray-100 bg-gray-50 text-xs uppercase tracking-wide text-gray-400 dark:border-gray-800 dark:bg-gray-950">
            <th className="px-4 py-3 font-medium">Alumno / materia</th>
            <th className="px-4 py-3 text-center font-medium">Páginas</th>
            <th className="px-4 py-3 text-right font-medium">Conteo</th>
          </tr>
        </thead>
        <tbody>
          {datos.map(({ alumno, asignadas, total }, indice) => {
            const fondoCabecera = "bg-blue-50 dark:bg-blue-500/10";
            const fondoCuerpo =
              indice % 2 === 0
                ? "bg-white dark:bg-gray-900"
                : "bg-gray-50/70 dark:bg-gray-950/70";
            return (
              <Fragment key={alumno.id_alumno_c}>
                <tr className={fondoCabecera}>
                  <td className="border-t-2 border-l-4 border-t-gray-300 border-l-blue-500 px-4 py-3 dark:border-t-gray-700 dark:border-l-blue-400">
                    <div className="flex items-center gap-2">
                      <UserSearch className="h-4 w-4 shrink-0 text-blue-500 dark:text-blue-400" />
                      <span className="font-semibold text-gray-900 dark:text-gray-100">
                        {alumno.nombre}
                      </span>
                    </div>
                    <div className="mt-0.5 pl-6 text-[11px] font-normal text-gray-500 dark:text-gray-400">
                      {asignadas.length} {asignadas.length === 1 ? "materia" : "materias"}
                    </div>
                  </td>
                  <td className="border-t-2 border-t-gray-300 px-4 py-3 text-center text-sm font-semibold tabular-nums text-gray-800 dark:border-t-gray-700 dark:text-gray-100">
                    {total}
                  </td>
                  <td className="border-t-2 border-t-gray-300 px-4 py-3 text-right text-[11px] uppercase tracking-wide text-gray-400 dark:border-t-gray-700">
                    total
                  </td>
                </tr>
                {asignadas.length === 0 ? (
                  <tr className={fondoCuerpo}>
                    <td
                      colSpan={3}
                      className="border-b border-gray-100 px-4 py-3 text-xs text-gray-400 dark:border-gray-800"
                    >
                      Sin materias asignadas.
                    </td>
                  </tr>
                ) : (
                  asignadas.map((materia) => {
                    const cantidad = paginas(alumno.id_alumno_c, materia.id_materia_c);
                    return (
                      <tr
                        key={materia.id_materia_c}
                        className={`${fondoCuerpo} hover:bg-blue-50/50 dark:hover:bg-blue-500/5`}
                      >
                        <td className="border-b border-gray-100 px-4 py-2.5 pl-8 text-gray-700 dark:border-gray-800 dark:text-gray-300">
                          {nombreMateriaSeguro(materia.nombre)}
                        </td>
                        <td className="border-b border-gray-100 px-4 py-2.5 text-center text-base font-semibold tabular-nums text-gray-900 dark:border-gray-800 dark:text-gray-100">
                          {cantidad}
                        </td>
                        <td className="border-b border-gray-100 px-4 py-2.5 text-right dark:border-gray-800">
                          <ContadorPaginas
                            cantidad={cantidad}
                            etiqueta={`${materia.nombre} de ${alumno.nombre}`}
                            puedeEditar={puedeEditar}
                            onRestar={() => onAjustar(alumno.id_alumno_c, materia.id_materia_c, -1)}
                            onSumar={() => onAjustar(alumno.id_alumno_c, materia.id_materia_c, 1)}
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function GrupoCMatriz({ alumnos, materias, inscripciones, paginas }) {
  const usadas = materias.filter((materia) =>
    inscripciones.some((i) => i.id_materia_c === materia.id_materia_c)
  );

  if (alumnos.length === 0 || usadas.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-4 py-10 text-center text-sm text-gray-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-400">
        Aún no hay materias asignadas para mostrar la matriz.
      </div>
    );
  }

  const totalPorMateria = new Map(
    usadas.map((materia) => [
      materia.id_materia_c,
      alumnos.reduce((suma, alumno) => suma + paginas(alumno.id_alumno_c, materia.id_materia_c), 0),
    ])
  );

  return (
    <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead>
          <tr className="border-b border-gray-200 bg-gray-50 text-xs uppercase tracking-wide text-gray-400 dark:border-gray-700 dark:bg-gray-950">
            <th className="sticky left-0 z-10 border-r border-gray-200 bg-gray-50 px-4 py-3 font-medium dark:border-gray-700 dark:bg-gray-950">
              Alumno
            </th>
            {usadas.map((materia) => (
              <th key={materia.id_materia_c} className="whitespace-nowrap px-3 py-3 text-center font-medium">
                {nombreMateriaSeguro(materia.nombre)}
              </th>
            ))}
            <th className="px-4 py-3 text-center font-medium">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
          {alumnos.map((alumno, indice) => {
            const total = usadas.reduce(
              (suma, materia) => suma + paginas(alumno.id_alumno_c, materia.id_materia_c),
              0
            );
            const fondo =
              indice % 2 === 0
                ? "bg-white dark:bg-gray-900"
                : "bg-gray-50/70 dark:bg-gray-950/70";
            return (
              <tr
                key={alumno.id_alumno_c}
                className={`${fondo} hover:bg-blue-50/60 dark:hover:bg-blue-500/5`}
              >
                <td
                  className={`sticky left-0 z-10 whitespace-nowrap border-r border-gray-200 px-4 py-3 font-medium text-gray-900 dark:border-gray-700 dark:text-gray-100 ${fondo}`}
                >
                  <span className="flex items-center gap-2">
                    <UserSearch className="h-4 w-4 shrink-0 text-blue-500 dark:text-blue-400" />
                    {alumno.nombre}
                  </span>
                </td>
                {usadas.map((materia) => {
                  const asignada = inscripciones.some(
                    (i) => i.id_alumno_c === alumno.id_alumno_c && i.id_materia_c === materia.id_materia_c
                  );
                  return (
                    <td
                      key={materia.id_materia_c}
                      className="px-3 py-3 text-center tabular-nums text-gray-700 dark:text-gray-300"
                    >
                      {asignada ? paginas(alumno.id_alumno_c, materia.id_materia_c) : "—"}
                    </td>
                  );
                })}
                <td className="px-4 py-3 text-center font-semibold tabular-nums text-gray-900 dark:text-gray-100">
                  {total}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-t-gray-300 bg-gray-50 font-semibold text-gray-900 dark:border-t-gray-700 dark:bg-gray-950 dark:text-gray-100">
            <td className="sticky left-0 z-10 border-r border-gray-200 bg-gray-50 px-4 py-3 dark:border-gray-700 dark:bg-gray-950">
              Total
            </td>
            {usadas.map((materia) => (
              <td key={materia.id_materia_c} className="px-3 py-3 text-center tabular-nums">
                {totalPorMateria.get(materia.id_materia_c) ?? 0}
              </td>
            ))}
            <td className="px-4 py-3 text-center tabular-nums">
              {[...totalPorMateria.values()].reduce((suma, n) => suma + n, 0)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function ModalAdministrarGrupo({ alumnos, materias, onCerrar, onRecargar, onToast }) {
  const [nuevoAlumno, setNuevoAlumno] = useState("");
  const [nuevaMateria, setNuevaMateria] = useState("");
  const [editandoAlumno, setEditandoAlumno] = useState(null);
  const [editandoMateria, setEditandoMateria] = useState(null);
  const [confirmar, setConfirmar] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const ejecutar = async (accion, mensaje) => {
    setGuardando(true);
    try {
      await accion();
      await onRecargar();
      if (mensaje) onToast(mensaje);
      return true;
    } catch (err) {
      onToast(err.message);
      return false;
    } finally {
      setGuardando(false);
    }
  };

  const agregarAlumno = async (e) => {
    e.preventDefault();
    const nombre = nuevoAlumno.trim();
    if (!nombre) return;
    const ok = await ejecutar(() => createGrupoCAlumno(nombre), "Alumno agregado.");
    if (ok) setNuevoAlumno("");
  };

  const agregarMateria = async (e) => {
    e.preventDefault();
    const nombre = nuevaMateria.trim();
    if (!nombre) return;
    const ok = await ejecutar(() => createGrupoCMateria(nombre), "Materia agregada.");
    if (ok) setNuevaMateria("");
  };

  const guardarAlumno = async (alumno) => {
    const nombre = String(editandoAlumno?.nombre ?? "").trim();
    if (!nombre) return;
    const ok = await ejecutar(
      () => updateGrupoCAlumno(alumno.id_alumno_c, nombre),
      "Alumno actualizado."
    );
    if (ok) setEditandoAlumno(null);
  };

  const guardarMateria = async (materia) => {
    const nombre = String(editandoMateria?.nombre ?? "").trim();
    if (!nombre) return;
    const ok = await ejecutar(
      () => updateGrupoCMateria(materia.id_materia_c, nombre),
      "Materia actualizada."
    );
    if (ok) setEditandoMateria(null);
  };

  const eliminar = async () => {
    if (!confirmar) return;
    const ok = await ejecutar(
      () =>
        confirmar.tipo === "alumno"
          ? deleteGrupoCAlumno(confirmar.id)
          : deleteGrupoCMateria(confirmar.id),
      confirmar.tipo === "alumno" ? "Alumno eliminado." : "Materia eliminada."
    );
    if (ok) setConfirmar(null);
  };

  const campo =
    "w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-100 dark:focus:bg-gray-800 dark:focus:ring-blue-500/25";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl dark:bg-gray-900 sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Administrar Grupo C</h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Alumnos y materias disponibles para los conteos.
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-300"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <section>
            <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Alumnos</h4>
            <form onSubmit={agregarAlumno} className="mt-2 flex gap-2">
              <input
                value={nuevoAlumno}
                onChange={(e) => setNuevoAlumno(e.target.value)}
                placeholder="Nombre del alumno"
                className={campo}
              />
              <button
                type="submit"
                disabled={guardando || !nuevoAlumno.trim()}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <Plus className="h-4 w-4" />
              </button>
            </form>
            <ul className="mt-3 divide-y divide-gray-100 rounded-xl border border-gray-100 dark:divide-gray-800 dark:border-gray-800">
              {alumnos.map((alumno) => (
                <li key={alumno.id_alumno_c} className="flex items-center gap-2 px-3 py-2">
                  {editandoAlumno?.id === alumno.id_alumno_c ? (
                    <>
                      <input
                        value={editandoAlumno.nombre}
                        onChange={(e) => setEditandoAlumno({ ...editandoAlumno, nombre: e.target.value })}
                        className={`${campo} py-1.5`}
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => guardarAlumno(alumno)}
                        disabled={guardando}
                        className="rounded-full p-1.5 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10"
                        aria-label="Guardar"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditandoAlumno(null)}
                        className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
                        aria-label="Cancelar"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 truncate text-sm text-gray-700 dark:text-gray-300">
                        {alumno.nombre}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditandoAlumno({ id: alumno.id_alumno_c, nombre: alumno.nombre })}
                        className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
                        aria-label={`Editar ${alumno.nombre}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmar({ tipo: "alumno", id: alumno.id_alumno_c, nombre: alumno.nombre })
                        }
                        className="rounded-full p-1.5 text-red-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                        aria-label={`Eliminar ${alumno.nombre}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Materias</h4>
            <form onSubmit={agregarMateria} className="mt-2 flex gap-2">
              <input
                value={nuevaMateria}
                onChange={(e) => setNuevaMateria(e.target.value)}
                placeholder="Nombre de la materia"
                className={campo}
              />
              <button
                type="submit"
                disabled={guardando || !nuevaMateria.trim()}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <Plus className="h-4 w-4" />
              </button>
            </form>
            <ul className="mt-3 divide-y divide-gray-100 rounded-xl border border-gray-100 dark:divide-gray-800 dark:border-gray-800">
              {materias.map((materia) => (
                <li key={materia.id_materia_c} className="flex items-center gap-2 px-3 py-2">
                  {editandoMateria?.id === materia.id_materia_c ? (
                    <>
                      <input
                        value={editandoMateria.nombre}
                        onChange={(e) => setEditandoMateria({ ...editandoMateria, nombre: e.target.value })}
                        className={`${campo} py-1.5`}
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => guardarMateria(materia)}
                        disabled={guardando}
                        className="rounded-full p-1.5 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10"
                        aria-label="Guardar"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditandoMateria(null)}
                        className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
                        aria-label="Cancelar"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 truncate text-sm text-gray-700 dark:text-gray-300">
                        {materia.nombre}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditandoMateria({ id: materia.id_materia_c, nombre: materia.nombre })}
                        className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
                        aria-label={`Editar ${materia.nombre}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmar({ tipo: "materia", id: materia.id_materia_c, nombre: materia.nombre })
                        }
                        className="rounded-full p-1.5 text-red-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                        aria-label={`Eliminar ${materia.nombre}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>

        {confirmar && (
          <div className="mt-5 rounded-xl border border-red-100 bg-red-50 p-4 dark:border-red-500/30 dark:bg-red-500/10">
            <p className="text-sm text-red-700 dark:text-red-300">
              ¿Eliminar {confirmar.tipo === "alumno" ? "al alumno" : "la materia"}{" "}
              <strong>{confirmar.nombre}</strong>? Se borrarán sus asignaciones y conteos.
            </p>
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmar(null)}
                className="rounded-full border border-gray-200 bg-white px-4 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={eliminar}
                disabled={guardando}
                className="rounded-full bg-red-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                Eliminar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ModalAsignarMaterias({ alumno, materias, asignadas, onCerrar, onGuardar }) {
  const [seleccion, setSeleccion] = useState(() => new Set(asignadas));
  const [guardando, setGuardando] = useState(false);

  const toggle = (id) => {
    setSeleccion((prev) => {
      const siguiente = new Set(prev);
      if (siguiente.has(id)) siguiente.delete(id);
      else siguiente.add(id);
      return siguiente;
    });
  };

  const guardar = async () => {
    setGuardando(true);
    try {
      await onGuardar(alumno.id_alumno_c, [...seleccion]);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl dark:bg-gray-900">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Materias de {alumno.nombre}</h3>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Si quitas una materia, su conteo se conserva y reaparece al volver a asignarla.
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-300"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {materias.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
            Primero agrega materias en “Administrar grupo”.
          </p>
        ) : (
          <ul className="space-y-1">
            {materias.map((materia) => (
              <li key={materia.id_materia_c}>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800">
                  <input
                    type="checkbox"
                    checked={seleccion.has(materia.id_materia_c)}
                    onChange={() => toggle(materia.id_materia_c)}
                    className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-800"
                  />
                  {nombreMateriaSeguro(materia.nombre)}
                </label>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={guardar}
            disabled={guardando || materias.length === 0}
            className="inline-flex items-center gap-2 rounded-full bg-gray-900 px-5 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400 dark:bg-blue-600 dark:hover:bg-blue-500 dark:disabled:bg-gray-700 dark:disabled:text-gray-500"
          >
            {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
            Guardar
          </button>
        </div>
      </div>
    </div>
  );
}

function VistaGrupoC({ sesion }) {
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [seccion, setSeccion] = useState("individual");
  const [alumnoSel, setAlumnoSel] = useState("");
  const [asignando, setAsignando] = useState(null);
  const [administrando, setAdministrando] = useState(false);
  const [toast, setToast] = useState(null);
  const [comentarios, setComentarios] = useState([]);
  const [cargandoComentarios, setCargandoComentarios] = useState(false);
  const [errorComentarios, setErrorComentarios] = useState(null);
  const comentariosSeq = useRef(0);

  const rol = sesion?.rol ?? "admin";
  const puedeEditar = rol === "admin" || rol === "profesor_c";
  const soloAlumno = rol === "alumno_c";

  const recargar = useCallback(async () => {
    try {
      const nuevo = await fetchGrupoCDatos();
      setDatos(nuevo);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    recargar();
  }, [recargar]);

  const alumnos = datos?.alumnos ?? [];
  const materias = datos?.materias ?? [];
  const inscripciones = datos?.inscripciones ?? [];
  const paginasLista = datos?.paginas ?? [];

  useEffect(() => {
    if (cargando || !datos) return;
    if (soloAlumno) {
      const propio = datos.alumnos[0]?.id_alumno_c;
      if (propio) setAlumnoSel(String(propio));
      return;
    }
    if (!alumnoSel && datos.alumnos.length) {
      setAlumnoSel(String(datos.alumnos[0].id_alumno_c));
    }
  }, [cargando, datos, soloAlumno, alumnoSel]);

  const alumnoActual =
    alumnos.find((a) => String(a.id_alumno_c) === String(alumnoSel)) ?? alumnos[0] ?? null;
  const alumnoActualId = alumnoActual?.id_alumno_c ?? null;

  const cargarComentarios = useCallback(async (idAlumnoC) => {
    const secuencia = ++comentariosSeq.current;
    if (!idAlumnoC) {
      setComentarios([]);
      setErrorComentarios(null);
      setCargandoComentarios(false);
      return;
    }
    setCargandoComentarios(true);
    try {
      const lista = await fetchGrupoCComentarios(idAlumnoC);
      if (secuencia === comentariosSeq.current) {
        setComentarios(lista);
        setErrorComentarios(null);
      }
    } catch (err) {
      if (secuencia === comentariosSeq.current) {
        setComentarios([]);
        setErrorComentarios(err.message);
      }
    } finally {
      if (secuencia === comentariosSeq.current) setCargandoComentarios(false);
    }
  }, []);

  useEffect(() => {
    cargarComentarios(alumnoActualId);
  }, [alumnoActualId, cargarComentarios]);

  const sincronizar = useCallback(async () => {
    await recargar();
    await cargarComentarios(alumnoActualId);
  }, [recargar, cargarComentarios, alumnoActualId]);

  const crearComentario = async (payload) => {
    try {
      await crearGrupoCComentario(payload);
      await cargarComentarios(payload.id_alumno_c);
      setToast("Comentario agregado.");
    } catch (err) {
      setToast(err.message);
      throw err;
    }
  };

  const eliminarComentario = async (idComentario) => {
    try {
      await eliminarGrupoCComentario(idComentario);
      await cargarComentarios(alumnoActualId);
      setToast("Comentario eliminado.");
    } catch (err) {
      setToast(err.message);
      throw err;
    }
  };

  const paginas = useCallback(
    (idAlumnoC, idMateriaC) =>
      paginasLista.find(
        (p) => p.id_alumno_c === idAlumnoC && p.id_materia_c === idMateriaC
      )?.paginas ?? 0,
    [paginasLista]
  );

  const ajustar = async (idAlumnoC, idMateriaC, delta) => {
    if (!puedeEditar) return;
    setDatos((prev) => {
      if (!prev) return prev;
      const actual = prev.paginas.find(
        (p) => p.id_alumno_c === idAlumnoC && p.id_materia_c === idMateriaC
      );
      const nuevo = Math.max(0, (actual?.paginas ?? 0) + delta);
      const paginasActualizadas = actual
        ? prev.paginas.map((p) =>
            p.id_alumno_c === idAlumnoC && p.id_materia_c === idMateriaC
              ? { ...p, paginas: nuevo }
              : p
          )
        : [
            ...prev.paginas,
            { id_alumno_c: idAlumnoC, id_materia_c: idMateriaC, paginas: nuevo },
          ];
      return { ...prev, paginas: paginasActualizadas };
    });
    try {
      await ajustarGrupoCPaginas(idAlumnoC, idMateriaC, delta);
    } catch (err) {
      setToast(err.message);
      recargar();
    }
  };

  const asignarMaterias = async (idAlumnoC, ids) => {
    try {
      await guardarGrupoCInscripciones(idAlumnoC, ids);
      await sincronizar();
      setAsignando(null);
      setToast("Materias actualizadas.");
    } catch (err) {
      setToast(err.message);
    }
  };

  const materiasDe = (idAlumnoC) =>
    inscripciones
      .filter((i) => i.id_alumno_c === idAlumnoC)
      .map((i) => materias.find((m) => m.id_materia_c === i.id_materia_c))
      .filter(Boolean);

  if (cargando) {
    return <LoadingScreen />;
  }

  if (error) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-red-100 bg-white p-6 text-center shadow-sm dark:border-red-500/30 dark:bg-gray-900">
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-red-50 dark:bg-red-500/10">
          <X className="h-5 w-5 text-red-500 dark:text-red-400" />
        </div>
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">No se pudo cargar Grupo C</h3>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{error}</p>
        <p className="mt-2 text-xs text-gray-400">
          Verifica que el SQL de Grupo C ya se haya ejecutado en la base de datos.
        </p>
        <button
          type="button"
          onClick={() => {
            setCargando(true);
            recargar();
          }}
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <RotateCcw className="h-4 w-4" />
          Reintentar
        </button>
      </div>
    );
  }

  const tabs = soloAlumno
    ? [
        { id: "individual", nombre: "Individual", icon: UserSearch },
        { id: "horario", nombre: "Horario", icon: Calendar },
      ]
    : [
        { id: "individual", nombre: "Individual", icon: UserSearch },
        { id: "tabla", nombre: "Tabla", icon: ClipboardList },
        { id: "matriz", nombre: "Matriz general", icon: Table2 },
        { id: "horario", nombre: "Horario", icon: Calendar },
      ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-100">
            Páginas completadas
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {soloAlumno
              ? "Consulta el avance de tus libros de texto."
              : "Registro manual de páginas completadas por materia."}
          </p>
        </div>
        {puedeEditar && (
          <button
            type="button"
            onClick={() => setAdministrando(true)}
            className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            <UserCog className="h-4 w-4" />
            Administrar grupo
          </button>
        )}
      </div>

      <div className="inline-flex flex-wrap gap-1 rounded-full border border-gray-200 bg-white p-1 dark:border-gray-700 dark:bg-gray-900">
        {tabs.map((tab) => {
          const Icono = tab.icon;
          const activa = seccion === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSeccion(tab.id)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ${
                activa
                  ? "bg-gray-900 text-white dark:bg-blue-600"
                  : "text-gray-500 hover:bg-gray-50 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white"
              }`}
            >
              <Icono className="h-4 w-4" />
              {tab.nombre}
            </button>
          );
        })}
      </div>

      {seccion === "horario" ? (
        <GrupoCHorario puedeEditar={puedeEditar} />
      ) : soloAlumno ? (
        alumnoActual ? (
          <GrupoCIndividual
            alumno={alumnoActual}
            materias={materiasDe(alumnoActual.id_alumno_c)}
            paginas={(idMateriaC) => paginas(alumnoActual.id_alumno_c, idMateriaC)}
            comentarios={comentarios}
            cargandoComentarios={cargandoComentarios}
            errorComentarios={errorComentarios}
            puedeEditar={false}
            onAjustar={ajustar}
            onAsignar={() => {}}
            onCrearComentario={crearComentario}
            onEliminarComentario={eliminarComentario}
          />
        ) : (
          <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-4 py-10 text-center text-sm text-gray-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-400">
            Tu cuenta aún no tiene un alumno de Grupo C vinculado.
          </div>
        )
      ) : seccion === "individual" ? (
        alumnoActual ? (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Alumno
                <select
                  value={alumnoActual.id_alumno_c}
                  onChange={(e) => setAlumnoSel(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:focus:ring-blue-500/25 sm:min-w-64"
                >
                  {alumnos.map((alumno) => (
                    <option key={alumno.id_alumno_c} value={alumno.id_alumno_c}>
                      {alumno.nombre}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <GrupoCIndividual
              alumno={alumnoActual}
              materias={materiasDe(alumnoActual.id_alumno_c)}
              paginas={(idMateriaC) => paginas(alumnoActual.id_alumno_c, idMateriaC)}
              comentarios={comentarios}
              cargandoComentarios={cargandoComentarios}
              errorComentarios={errorComentarios}
              puedeEditar={puedeEditar}
              onAjustar={ajustar}
              onAsignar={() => setAsignando(alumnoActual)}
              onCrearComentario={crearComentario}
              onEliminarComentario={eliminarComentario}
            />
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-4 py-10 text-center text-sm text-gray-500 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-400">
            Agrega alumnos desde “Administrar grupo”.
          </div>
        )
      ) : seccion === "tabla" ? (
        <GrupoCTabla
          alumnos={alumnos}
          materias={materias}
          inscripciones={inscripciones}
          paginas={paginas}
          puedeEditar={puedeEditar}
          onAjustar={ajustar}
        />
      ) : (
        <GrupoCMatriz
          alumnos={alumnos}
          materias={materias}
          inscripciones={inscripciones}
          paginas={paginas}
        />
      )}

      {administrando && (
        <ModalAdministrarGrupo
          alumnos={alumnos}
          materias={materias}
          onCerrar={() => setAdministrando(false)}
          onRecargar={sincronizar}
          onToast={setToast}
        />
      )}

      {asignando && (
        <ModalAsignarMaterias
          alumno={asignando}
          materias={materias}
          asignadas={materiasDe(asignando.id_alumno_c).map((m) => m.id_materia_c)}
          onCerrar={() => setAsignando(null)}
          onGuardar={asignarMaterias}
        />
      )}

      <Toast mensaje={toast} onclose={() => setToast(null)} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Vista nueva: Usuarios (solo admin)                                 */
/* ------------------------------------------------------------------ */

function VistaUsuarios({ alumnos }) {
  const [usuarios, setUsuarios] = useState([]);
  const [alumnosC, setAlumnosC] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [form, setForm] = useState({
    usuario: "",
    contrasena: "",
    rol: "direccion",
    id_alumno: "",
    id_alumno_c: "",
  });
  const [guardando, setGuardando] = useState(false);
  const [eliminando, setEliminando] = useState(null);
  const [cambiando, setCambiando] = useState(null);
  const [nuevaContrasena, setNuevaContrasena] = useState("");
  const [claveAlumnos, setClaveAlumnos] = useState(null);
  const [claveInput, setClaveInput] = useState("");
  const [guardandoClave, setGuardandoClave] = useState(false);
  const [generandoCuentas, setGenerandoCuentas] = useState(false);
  const [cuentasAlumnos, setCuentasAlumnos] = useState(null);
  const [verContrasena, setVerContrasena] = useState(null);
  const [copiado, setCopiado] = useState(null);
  const miSesion = obtenerSesion();

  const cargar = useCallback(async () => {
    try {
      const lista = await fetchUsuarios();
      setUsuarios(lista);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useEffect(() => {
    fetchGrupoCAlumnos()
      .then((lista) => setAlumnosC(lista))
      .catch(() => setAlumnosC([]));
  }, []);

  useEffect(() => {
    fetchClaveAlumnos()
      .then((data) => setClaveAlumnos(data))
      .catch(() => setClaveAlumnos({ definido: false }));
  }, []);

  const crear = async (e) => {
    e.preventDefault();
    if (!form.usuario.trim() || !form.contrasena) return;
    setGuardando(true);
    setError(null);
    try {
      await createUsuario({
        usuario: form.usuario.trim(),
        contrasena: form.contrasena,
        rol: form.rol,
        id_alumno: form.rol === "padre" && form.id_alumno ? Number(form.id_alumno) : null,
        id_alumno_c:
          form.rol === "alumno_c" && form.id_alumno_c ? Number(form.id_alumno_c) : null,
      });
      setForm({
        usuario: "",
        contrasena: "",
        rol: "direccion",
        id_alumno: "",
        id_alumno_c: "",
      });
      await cargar();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const confirmarEliminacion = async () => {
    if (!eliminando) return;
    setGuardando(true);
    try {
      await deleteUsuario(eliminando.id_usuario);
      setEliminando(null);
      await cargar();
    } catch (err) {
      setError(err.message);
      setEliminando(null);
    } finally {
      setGuardando(false);
    }
  };

  const guardarContrasena = async () => {
    if (!cambiando || !nuevaContrasena) return;
    setGuardando(true);
    try {
      await updateUsuario(cambiando.id_usuario, { contrasena: nuevaContrasena });
      setCambiando(null);
      setNuevaContrasena("");
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const guardarClave = async () => {
    if (claveInput.trim().length < 6) {
      setError("La clave secreta debe tener al menos 6 caracteres.");
      return;
    }
    setGuardandoClave(true);
    setError(null);
    try {
      await guardarClaveAlumnos(claveInput.trim());
      setClaveAlumnos({ definido: true });
      setClaveInput("");
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardandoClave(false);
    }
  };

  const generarCuentas = async () => {
    setGenerandoCuentas(true);
    setError(null);
    try {
      const lista = await crearUsuariosAlumnosC();
      setCuentasAlumnos(lista);
      await cargar();
    } catch (err) {
      setError(err.message);
    } finally {
      setGenerandoCuentas(false);
    }
  };

  const verContrasenaDe = async (u) => {
    setError(null);
    try {
      const data = await obtenerContrasenaUsuario(u.id_usuario);
      setVerContrasena(data);
    } catch (err) {
      setError(err.message);
    }
  };

  const copiar = async (texto, marca) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(marca);
      setTimeout(() => setCopiado((actual) => (actual === marca ? null : actual)), 1500);
    } catch {
      setError("No se pudo copiar. Copia manualmente.");
    }
  };

  const copiarTodas = () => {
    if (!cuentasAlumnos) return;
    const texto = cuentasAlumnos
      .map((c) => `${c.nombre} · usuario: ${c.usuario} · contrasena: ${c.contrasena}`)
      .join("\n");
    copiar(texto, "__todas__");
  };

  const nombreAlumno = (id) =>
    alumnos.find((a) => a.id_alumno === id)?.nombre ?? "—";

  const nombreAlumnoC = (id) =>
    alumnosC.find((a) => a.id_alumno_c === id)?.nombre ?? "—";

  const campoSelect =
    "w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 px-3.5 py-2.5 text-sm text-gray-900 dark:text-gray-100 focus:border-blue-500 focus:bg-white dark:focus:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-500/25";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-100">Usuarios</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Cuentas de acceso a la pagina. Los padres se vinculan a un alumno y los alumnos de Grupo C a su registro.
        </p>
      </div>

      <form
        onSubmit={crear}
        className="rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-sm sm:p-5"
      >
        <h3 className="mb-4 text-sm font-semibold text-gray-900 dark:text-gray-100">Nueva cuenta</h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">Usuario</label>
            <input
              type="text"
              value={form.usuario}
              onChange={(e) => setForm({ ...form, usuario: e.target.value })}
              className={campoSelect}
              placeholder="ej. padre.perez"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">Contrasena</label>
            <input
              type="password"
              value={form.contrasena}
              onChange={(e) => setForm({ ...form, contrasena: e.target.value })}
              className={campoSelect}
              placeholder="minimo 4 caracteres"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">Rol</label>
            <select
              value={form.rol}
              onChange={(e) =>
                setForm({
                  ...form,
                  rol: e.target.value,
                  id_alumno: "",
                  id_alumno_c: "",
                })
              }
              className={campoSelect}
            >
              <option value="direccion">Direccion</option>
              <option value="padre">Padre</option>
              <option value="admin">Administrador</option>
              <option value="profesor_c">Profesor Grupo C</option>
              <option value="alumno_c">Alumno Grupo C</option>
            </select>
          </div>
          {form.rol === "padre" && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">Alumno vinculado</label>
              <select
                value={form.id_alumno}
                onChange={(e) => setForm({ ...form, id_alumno: e.target.value })}
                className={campoSelect}
              >
                <option value="">Selecciona un alumno</option>
                {alumnos.map((a) => (
                  <option key={a.id_alumno} value={a.id_alumno}>
                    {a.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}
          {form.rol === "alumno_c" && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-gray-500 dark:text-gray-400">
                Alumno de Grupo C
              </label>
              <select
                value={form.id_alumno_c}
                onChange={(e) => setForm({ ...form, id_alumno_c: e.target.value })}
                className={campoSelect}
              >
                <option value="">Selecciona un alumno</option>
                {alumnosC.map((a) => (
                  <option key={a.id_alumno_c} value={a.id_alumno_c}>
                    {a.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <button
          type="submit"
          disabled={
            guardando ||
            !form.usuario.trim() ||
            !form.contrasena ||
            (form.rol === "padre" && !form.id_alumno) ||
            (form.rol === "alumno_c" && !form.id_alumno_c)
          }
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-gray-900 dark:bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-gray-800 dark:hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-gray-200 dark:disabled:bg-gray-700 disabled:text-gray-400 dark:disabled:text-gray-500"
        >
          {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
          Crear cuenta
        </button>
      </form>

      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-500/10 px-4 py-2.5 text-sm text-red-600 dark:text-red-400">{error}</div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead>
            <tr className="border-b border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 text-xs uppercase tracking-wide text-gray-400">
              <th className="px-4 py-3 font-medium">Usuario</th>
              <th className="px-4 py-3 font-medium">Rol</th>
              <th className="px-4 py-3 font-medium">Alumno vinculado</th>
              <th className="px-4 py-3 text-right font-medium">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
            {cargando ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-sm text-gray-400">
                  Cargando usuarios...
                </td>
              </tr>
            ) : usuarios.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-sm text-gray-400">
                  No hay usuarios registrados.
                </td>
              </tr>
            ) : (
              usuarios.map((u) => {
                const soyYo = u.id_usuario === miSesion?.id;
                return (
                  <tr key={u.id_usuario} className="hover:bg-gray-50 dark:hover:bg-gray-800">
                    <td className="px-4 py-3">
                      <span className="font-medium text-gray-900 dark:text-gray-100">{u.usuario}</span>
                      {soyYo && (
                        <span className="ml-2 text-xs text-gray-400">(tu cuenta)</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-block rounded-full bg-blue-50 dark:bg-blue-500/10 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-300">
                        {NOMBRES_ROL[u.rol] || u.rol}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-300">
                      {u.rol === "padre"
                        ? nombreAlumno(u.id_alumno)
                        : u.rol === "alumno_c"
                          ? nombreAlumnoC(u.id_alumno_c)
                          : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        {u.rol === "alumno_c" && u.id_alumno_c && (
                          <button
                            type="button"
                            onClick={() => verContrasenaDe(u)}
                            className="rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-1 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                          >
                            Ver
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setCambiando(u);
                            setNuevaContrasena("");
                          }}
                          className="rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-1 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                        >
                          Contrasena
                        </button>
                        <button
                          type="button"
                          disabled={soyYo}
                          onClick={() => setEliminando(u)}
                          className="rounded-full border border-red-100 dark:border-red-500/30 bg-white dark:bg-gray-900 px-3 py-1 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 disabled:cursor-not-allowed disabled:border-gray-100 dark:disabled:border-gray-800 disabled:text-gray-300 dark:disabled:text-gray-600"
                        >
                          Eliminar
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              Cuentas de alumnos de Grupo C
            </h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Contraseñas fáciles de recordar: nombre + 4 números (ej. <span className="font-mono">andrea-4821</span>).
              Los números salen de una clave secreta que solo tú conoces; los alumnos no pueden calcular la de sus compañeros.
            </p>
          </div>
          {claveAlumnos?.definido ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-3 py-1.5 text-xs font-medium text-green-700 dark:bg-green-500/10 dark:text-green-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Clave secreta configurada
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
              <KeyRound className="h-3.5 w-3.5" />
              Falta la clave secreta
            </span>
          )}
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
          <label className="flex-1 text-xs font-medium text-gray-500 dark:text-gray-400">
            Clave secreta (mínimo 6 caracteres)
            <input
              type="password"
              value={claveInput}
              onChange={(e) => setClaveInput(e.target.value)}
              placeholder="Solo tú la conoces; no se muestra a los alumnos"
              className={`${campoSelect} mt-1`}
            />
          </label>
          <button
            type="button"
            onClick={guardarClave}
            disabled={guardandoClave || claveInput.trim().length < 6}
            className="inline-flex items-center gap-2 rounded-full bg-gray-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400 dark:bg-blue-600 dark:hover:bg-blue-500 dark:disabled:bg-gray-700 dark:disabled:text-gray-500"
          >
            {guardandoClave && <Loader2 className="h-4 w-4 animate-spin" />}
            Guardar clave
          </button>
        </div>
        <p className="mt-1.5 text-[11px] text-gray-400">
          Si cambias la clave después de crear las cuentas, las próximas contraseñas saldrán distintas:
          vuelve a pulsar “Crear/actualizar cuentas” antes de repartirlas.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={generarCuentas}
            disabled={generandoCuentas || !claveAlumnos?.definido}
            className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-400 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800 dark:disabled:text-gray-600"
          >
            {generandoCuentas ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
            Crear/actualizar cuentas
          </button>
          {cuentasAlumnos && cuentasAlumnos.length > 0 && (
            <button
              type="button"
              onClick={copiarTodas}
              className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              <Copy className="h-3.5 w-3.5" />
              {copiado === "__todas__" ? "Copiado" : "Copiar todas"}
            </button>
          )}
        </div>

        {cuentasAlumnos && (
          <div className="mt-4 overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-800">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50 text-xs uppercase tracking-wide text-gray-400 dark:border-gray-800 dark:bg-gray-950">
                  <th className="px-4 py-2.5 font-medium">Alumno</th>
                  <th className="px-4 py-2.5 font-medium">Usuario</th>
                  <th className="px-4 py-2.5 font-medium">Contraseña</th>
                  <th className="px-4 py-2.5 text-right font-medium">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                {cuentasAlumnos.map((c) => (
                  <tr key={c.usuario} className="hover:bg-gray-50 dark:hover:bg-gray-800">
                    <td className="px-4 py-2.5 text-gray-700 dark:text-gray-300">{c.nombre}</td>
                    <td className="px-4 py-2.5 font-medium text-gray-900 dark:text-gray-100">{c.usuario}</td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex items-center gap-2">
                        <code className="rounded bg-gray-100 px-2 py-0.5 font-mono text-xs text-gray-800 dark:bg-gray-800 dark:text-gray-200">
                          {c.contrasena}
                        </code>
                        <button
                          type="button"
                          onClick={() => copiar(c.contrasena, c.usuario)}
                          className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-300"
                          title="Copiar contraseña"
                        >
                          {copiado === c.usuario ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          c.creado
                            ? "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-300"
                            : "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300"
                        }`}
                      >
                        {c.creado ? "Creada" : "Actualizada"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {eliminando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Eliminar usuario</h3>
              <button
                type="button"
                onClick={() => setEliminando(null)}
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Se eliminara la cuenta <span className="font-medium">{eliminando.usuario}</span>.
              Esta persona dejara de poder entrar.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEliminando(null)}
                className="rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarEliminacion}
                disabled={guardando}
                className="inline-flex items-center gap-2 rounded-full bg-red-600 px-5 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-gray-200 dark:disabled:bg-gray-700 disabled:text-gray-400 dark:disabled:text-gray-500"
              >
                {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {cambiando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white dark:bg-gray-900 p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Cambiar contrasena</h3>
              <button
                type="button"
                onClick={() => setCambiando(null)}
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-3 text-sm text-gray-600 dark:text-gray-300">
              Cuenta: <span className="font-medium">{cambiando.usuario}</span>
            </p>
            <input
              type="password"
              value={nuevaContrasena}
              onChange={(e) => setNuevaContrasena(e.target.value)}
              placeholder="Nueva contrasena"
              className={campoSelect}
              autoFocus
            />
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setCambiando(null)}
                className="rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={guardarContrasena}
                disabled={guardando || !nuevaContrasena}
                className="inline-flex items-center gap-2 rounded-full bg-gray-900 dark:bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-gray-800 dark:hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-gray-200 dark:disabled:bg-gray-700 disabled:text-gray-400 dark:disabled:text-gray-500"
              >
                {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {verContrasena && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl bg-white p-6 shadow-xl dark:bg-gray-900">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Contraseña de la cuenta</h3>
              <button
                type="button"
                onClick={() => setVerContrasena(null)}
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Cuenta: <span className="font-medium">{verContrasena.usuario}</span>
            </p>
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-gray-100 bg-gray-50 px-3 py-2.5 dark:border-gray-800 dark:bg-gray-950">
              <code className="font-mono text-sm text-gray-900 dark:text-gray-100">{verContrasena.contrasena}</code>
              <button
                type="button"
                onClick={() => copiar(verContrasena.contrasena, "modal")}
                className="rounded-full p-1.5 text-gray-400 hover:bg-white hover:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-300"
                title="Copiar"
              >
                {copiado === "modal" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setVerContrasena(null)}
                className="rounded-full bg-gray-900 px-5 py-2 text-sm font-medium text-white hover:bg-gray-800 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Aplicacion principal                                                */
/* ------------------------------------------------------------------ */

export default function App() {
  const [tema, setTema] = useState(temaInicial);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [autenticado, setAutenticado] = useState(isLoggedIn);
  const [sesion, setSesion] = useState(null);
  const [vista, setVista] = useState("credenciales");
  const [cargando, setCargando] = useState(true);
  const [alumnos, setAlumnos] = useState([]);
  const [materias, setMaterias] = useState([]);
  const [inscripciones, setInscripciones] = useState([]);
  const [progreso, setProgreso] = useState([]);
  const [notasMateria, setNotasMateria] = useState([]);
  const [bitacora, setBitacora] = useState([]);
  const [notificacion, setNotificacion] = useState(null);
  const [errorCarga, setErrorCarga] = useState(null);
  const [avisoSesion, setAvisoSesion] = useState("");
  const prevMateriaRef = useRef(null);
  const notifActivaRef = useRef(false);
  const horarioRef = useRef(null);

  const cerrarNotificacion = useCallback(() => {
    setNotificacion(null);
    notifActivaRef.current = false;
  }, []);

  useEffect(() => {
    const raiz = document.documentElement;
    const oscuro = tema === "oscuro";
    raiz.classList.toggle("dark", oscuro);
    raiz.style.colorScheme = oscuro ? "dark" : "light";
    try {
      localStorage.setItem(CLAVE_TEMA, tema);
    } catch {}
  }, [tema]);

  const alternarTema = useCallback(
    () => setTema((actual) => (actual === "oscuro" ? "claro" : "oscuro")),
    []
  );

  const cerrarMenu = useCallback(() => setMenuAbierto(false), []);

  // Escape cierra el menu lateral
  useEffect(() => {
    if (!menuAbierto) return undefined;
    const alTeclear = (e) => {
      if (e.key === "Escape") setMenuAbierto(false);
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [menuAbierto]);

  // bloquea el scroll del fondo mientras el menu esta abierto
  useEffect(() => {
    if (!menuAbierto) return undefined;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = anterior;
    };
  }, [menuAbierto]);

  // al pasar a escritorio el sidebar fijo toma el control
  useEffect(() => {
    const consulta = window.matchMedia("(min-width: 1024px)");
    const alCambiar = (e) => {
      if (e.matches) setMenuAbierto(false);
    };
    consulta.addEventListener("change", alCambiar);
    return () => consulta.removeEventListener("change", alCambiar);
  }, []);

  // al cambiar de vista se cierra el menu
  useEffect(() => {
    setMenuAbierto(false);
  }, [vista]);

  useEffect(() => {
    if (!autenticado) return undefined;
    const rol = obtenerSesion()?.rol;
    if (rol === "profesor_c" || rol === "alumno_c") return undefined;
    let cancelado = false;

    cargarHorario().then((data) => {
      if (!cancelado) horarioRef.current = data;
    });

    const detectar = () => {
      const horario = horarioRef.current;
      if (!horario) return;
      const estado = obtenerEstadoActual();
      const materia = obtenerMateriaActual(horario, estado);
      const clave = `${new Date().getDay()}-${estado.bloqueIdx}-${materia}`;

      if (prevMateriaRef.current === null) {
        prevMateriaRef.current = clave;
        return;
      }
      if (prevMateriaRef.current === clave) return;
      prevMateriaRef.current = clave;
      if (!materia || notifActivaRef.current) return;

      notifActivaRef.current = true;
      const diaNombre = estado.diaIdx >= 0 ? DIAS[estado.diaIdx] : "";
      const bloque = estado.bloqueIdx >= 0 ? BLOQUES[estado.bloqueIdx] : null;
      const mensaje = bloque ? `${diaNombre} · ${bloque.inicio} – ${bloque.fin}` : diaNombre;

      setNotificacion({ titulo: materia, mensaje });

      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        try {
          new Notification("Horario escolar", {
            body: `${materia} · ${mensaje}`,
            icon: "/magnoliaslogo.jpeg",
          });
        } catch {}
      }
    };

    const t = setInterval(detectar, 30000);
    const detectarVisible = () => {
      if (!document.hidden) detectar();
    };
    document.addEventListener("visibilitychange", detectarVisible);

    return () => {
      cancelado = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", detectarVisible);
    };
  }, [autenticado]);

  const cargarDatos = useCallback(async () => {
    const rolSesion = obtenerSesion()?.rol;
    if (rolSesion === "profesor_c" || rolSesion === "alumno_c") {
      // Estos roles solo usan la seccion Grupo C, que carga sus propios datos.
      setCargando(false);
      return;
    }
    try {
      const [a, m, i, p] = await Promise.all([
        fetchAlumnos(),
        fetchMaterias(),
        fetchInscripciones(),
        fetchProgreso(),
      ]);
      setAlumnos(a);
      setMaterias(m);
      setInscripciones(i);
      setProgreso(p);
      setErrorCarga(null);
      // notas_materia puede no existir aun (tabla nueva): no romper la carga
      fetchNotasMateria().then(setNotasMateria).catch(() => {});
      // la bitacora es solo admin; para otros roles la peticion da 403
      if (obtenerSesion()?.rol === "admin") {
        fetchBitacora().then(setBitacora).catch(() => {});
      }
    } catch (err) {
      console.error("Error cargando datos:", err);
      if (err.message.includes("401") || err.message.includes("Token")) {
        clearToken();
        setSesion(null);
        setAvisoSesion("Tu sesion expiro, inicia sesion de nuevo.");
        setAutenticado(false);
      } else {
        setErrorCarga(err.message || "No se pudieron cargar los datos.");
      }
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    if (autenticado) {
      setCargando(true);
      cargarDatos();
    }
  }, [autenticado, cargarDatos]);

  const manejarLogin = () => {
    const s = obtenerSesion();
    setSesion(s);
    setAvisoSesion("");
    setErrorCarga(null);
    setAutenticado(true);
    setCargando(true);
    // vista inicial segun el rol
    const ids = VISTAS_POR_ROL[s?.rol] ?? VISTAS_POR_ROL.admin;
    setVista(s?.rol === "admin" ? "credenciales" : ids[0]);
  };

  const manejarLogout = () => {
    clearToken();
    setMenuAbierto(false);
    setSesion(null);
    setAutenticado(false);
    setVista("credenciales");
    setAlumnos([]);
    setMaterias([]);
    setInscripciones([]);
    setProgreso([]);
    setNotasMateria([]);
    setBitacora([]);
  };

  const manejarRegistro = useCallback(async (idAlumno, idMateria, hito) => {
    await registrarAvance(idAlumno, idMateria, hito);
    const p = await fetchProgreso();
    setProgreso(p);
  }, []);

  const manejarRegistroLote = useCallback(async (idAlumno, hito, materiasIds) => {
    await registrarAvanceLote(idAlumno, hito, materiasIds);
    const p = await fetchProgreso();
    setProgreso(p);
  }, []);

  const manejarActualizarAlumno = useCallback(async () => {
    const [a, m, i] = await Promise.all([
      fetchAlumnos(),
      fetchMaterias(),
      fetchInscripciones(),
    ]);
    setAlumnos(a);
    setMaterias(m);
    setInscripciones(i);
  }, []);

  const manejarActualizarProgreso = useCallback(async () => {
    const p = await fetchProgreso();
    setProgreso(p);
    fetchNotasMateria().then(setNotasMateria).catch(() => {});
    // la sync de Canvas puede crear materias/inscripciones nuevas
    fetchMaterias().then(setMaterias).catch(() => {});
    fetchInscripciones().then(setInscripciones).catch(() => {});
    if (obtenerSesion()?.rol === "admin") {
      fetchBitacora().then(setBitacora).catch(() => {});
    }
  }, []);

  if (!autenticado) {
    return (
      <LoginForm
        onLogin={manejarLogin}
        aviso={avisoSesion}
        tema={tema}
        onCambiarTema={alternarTema}
      />
    );
  }

  // Vistas permitidas para el rol y redireccion si la actual no aplica
  const rol = sesion?.rol ?? "admin";
  const idsPermitidos = VISTAS_POR_ROL[rol] ?? VISTAS_POR_ROL.admin;
  const vistasVisibles = VISTAS.filter((v) => idsPermitidos.includes(v.id));
  const vistaSegura = idsPermitidos.includes(vista) ? vista : idsPermitidos[0];
  const soloLectura = rol !== "admin";

  const vistaActual = VISTAS.find((v) => v.id === vistaSegura);
  const fechaHoy = new Date().toLocaleDateString("es-MX", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="flex min-h-dvh flex-col bg-white dark:bg-gray-900 font-sans text-gray-900 dark:text-gray-100 lg:flex-row">
      {menuAbierto && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden"
          onClick={cerrarMenu}
          aria-hidden="true"
        />
      )}
      <aside
        id="menu-lateral"
        role={menuAbierto ? "dialog" : undefined}
        aria-modal={menuAbierto ? "true" : undefined}
        aria-label="Menu de navegacion"
        className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] shrink-0 flex-col overflow-y-auto overscroll-contain border-r border-gray-100 bg-white transition-[transform,visibility] duration-200 dark:border-gray-800 dark:bg-gray-900 lg:static lg:z-auto lg:w-64 lg:translate-x-0 lg:visible lg:transition-none ${
          menuAbierto ? "visible translate-x-0" : "invisible -translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-gray-100 dark:border-gray-800 px-4 py-4 lg:px-6 lg:py-6">
          <div className="flex items-center gap-3">
            <img
              src="/magnoliaslogo.jpeg"
              alt="Magnolias"
              className="h-10 w-10 rounded-xl object-cover"
            />
            <div>
              <p className="text-base font-semibold tracking-tight text-gray-900 dark:text-gray-100">Calificaciones</p>
              <p className="text-xs text-gray-400">Ciclo escolar 2026</p>
            </div>
          </div>
          <button
            type="button"
            onClick={cerrarMenu}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200 lg:hidden"
            aria-label="Cerrar menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav aria-label="Secciones" className="flex flex-1 flex-col gap-1 px-3 py-3">
          {vistasVisibles.map((v) => {
            const Icono = v.icon;
            const activa = v.id === vistaSegura;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  setVista(v.id);
                  cerrarMenu();
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium ${
                  activa ? "bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100" : "text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white"
                }`}
              >
                <Icono className={`h-4 w-4 shrink-0 ${activa ? "text-blue-600 dark:text-blue-400" : "text-gray-400"}`} />
                <span className="whitespace-nowrap">{v.nombre}</span>
              </button>
            );
          })}
        </nav>
        <div className="border-t border-gray-100 dark:border-gray-800 px-3 py-3">
          <div className="mb-2 px-3">
            <p className="truncate text-xs text-gray-400">
              {sesion?.usuario} · {NOMBRES_ROL[rol] ?? rol}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setMenuAbierto(false);
              manejarLogout();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span className="whitespace-nowrap">Cerrar sesion</span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900 px-4 py-4 lg:gap-4 lg:px-8 lg:py-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMenuAbierto(true)}
              aria-label="Abrir menu"
              aria-controls="menu-lateral"
              aria-expanded={menuAbierto}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate text-xl font-semibold tracking-tight text-gray-900 dark:text-gray-100 lg:text-2xl">{vistaActual?.nombre}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:gap-3">
            <BotonTema tema={tema} onCambiar={alternarTema} />
            <span className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 dark:bg-blue-500/10 dark:text-blue-300 sm:px-4 sm:text-sm">
              <Calendar className="h-4 w-4" />
              <span className="sm:hidden">Semana {semanaActual()}</span>
              <span className="hidden sm:inline">Semana de trabajo actual: semana {semanaActual()}</span>
            </span>
            <p className="hidden text-sm text-gray-400 sm:block">{fechaHoy}</p>
          </div>
        </header>

        <main className="flex-1 overflow-auto bg-gray-50 dark:bg-gray-950 px-4 py-5 lg:px-8 lg:py-8">
          {cargando ? (
            <LoadingScreen />
          ) : errorCarga ? (
            <div className="mx-auto max-w-md rounded-2xl border border-red-100 dark:border-red-500/30 bg-white dark:bg-gray-900 p-6 text-center shadow-sm">
              <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-red-50 dark:bg-red-500/10">
                <X className="h-5 w-5 text-red-500 dark:text-red-400" />
              </div>
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">No se pudieron cargar los datos</h3>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{errorCarga}</p>
              <button
                type="button"
                onClick={() => {
                  setCargando(true);
                  cargarDatos();
                }}
                className="mt-4 inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                <RotateCcw className="h-4 w-4" />
                Reintentar
              </button>
            </div>
          ) : vistaSegura === "credenciales" ? (
            <VistaCredenciales alumnos={alumnos} onActualizar={manejarActualizarAlumno} />
          ) : vistaSegura === "registro" ? (
            <VistaRegistro
              alumnos={alumnos}
              materias={materias}
              inscripciones={inscripciones}
              progreso={progreso}
              onRegistrar={manejarRegistro}
              onRegistrarLote={manejarRegistroLote}
            />
          ) : vistaSegura === "avance" ? (
            <VistaAvance
              alumnos={alumnos}
              materias={materias}
              inscripciones={inscripciones}
              progreso={progreso}
              notasMateria={notasMateria}
            />
          ) : vistaSegura === "boletas" ? (
            <VistaBoletas
              alumnos={alumnos}
              materias={materias}
              inscripciones={inscripciones}
              notasMateria={notasMateria}
            />
          ) : vistaSegura === "auditoria" ? (
            <VistaAuditoria
              alumnos={alumnos}
              materias={materias}
              progreso={progreso}
              bitacora={bitacora}
            />
          ) : vistaSegura === "usuarios" ? (
            <VistaUsuarios alumnos={alumnos} />
          ) : vistaSegura === "horario" ? (
            <VistaHorario soloLectura={soloLectura} />
          ) : vistaSegura === "grupo-c" ? (
            <VistaGrupoC sesion={sesion} />
          ) : (
            <VistaMatriz
              alumnos={alumnos}
              materias={materias}
              inscripciones={inscripciones}
              progreso={progreso}
              notasMateria={notasMateria}
              onActualizar={manejarActualizarProgreso}
              onRegistrar={manejarRegistro}
              soloLectura={soloLectura}
            />
          )}
        </main>
      </div>

      <NotificacionCambioClase notificacion={notificacion} onCerrar={cerrarNotificacion} />
    </div>
  );
}

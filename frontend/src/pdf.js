import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import logoBase64 from "./logo-base64.js";
import { MONTSERRAT_REGULAR, MONTSERRAT_SEMIBOLD } from "./fuente-base64.js";

export const ESCUELA = "Instituto Magnolias";
export const LEYENDA = "Carácter y talento para construir tu futuro.";
export const CICLO_ESCOLAR = "2026–2027";
export const DOCENTES_BOLETA = [
  "Christopher Yael Lazcano Tovar",
  "Gerardo Lopez Orozco",
  "Astrid Ivonne Jalife Van Pratt",
];
export const DIRECTORA = "Paulina Amozurrutia García";

const TINTA = [34, 49, 74];
const NAVY = [46, 62, 86];
const CARMESI = [166, 28, 70];
const GRIS = [107, 119, 137];
const FILETE = [217, 222, 230];
const FONDO_ALT = [246, 247, 249];

const HITOS = [
  "1", "2", "3", "4", "Int 1", "Parcial 1",
  "6", "7", "8", "9", "Int 2", "Parcial 2",
  "11", "12", "13", "Int 3", "Final",
];

function filtrarHitosAvance(hitos, hitoSeleccionado, hitoDesde, hitoHasta, filtro) {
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
}

function fechaStr() {
  return new Date().toLocaleDateString("es-MX", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function agregarLogo(doc) {
  doc.addImage(logoBase64, "JPEG", 267, 6, 20, 20);
}

function registrarFuentes(doc) {
  doc.addFileToVFS("Montserrat-Regular.ttf", MONTSERRAT_REGULAR);
  doc.addFont("Montserrat-Regular.ttf", "Montserrat", "normal");
  doc.addFileToVFS("Montserrat-SemiBold.ttf", MONTSERRAT_SEMIBOLD);
  doc.addFont("Montserrat-SemiBold.ttf", "Montserrat", "bold");
}

/* ------------------------------------------------------------------ */
/*  PDF: Avance individual de un alumno                                */
/* ------------------------------------------------------------------ */

export function generarPDFAvance({ alumnoNombre, datos, filtro, hitoSeleccionado, hitoDesde, hitoHasta }) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  agregarLogo(doc);

  const filtroHitoTexto =
    hitoSeleccionado === "todos"
      ? "Todos"
      : hitoSeleccionado === "rango"
        ? `Rango: ${hitoDesde} – ${hitoHasta}`
        : `Hito ${hitoSeleccionado}`;
  const filtroEstadoTexto = filtro === "todos" ? "Todos" : filtro === "entregados" ? "Entregados" : "Pendientes";

  doc.setFontSize(16);
  doc.text("Avance Individual", 14, 15);
  doc.setFontSize(11);
  doc.text(`Alumno: ${alumnoNombre}`, 14, 22);
  doc.text(`Hito: ${filtroHitoTexto}`, 14, 28);
  doc.text(`Estado: ${filtroEstadoTexto}`, 14, 34);
  doc.text(`Fecha: ${fechaStr()}`, 14, 40);

  let y = 48;

  for (const { materia, hitos } of datos) {
    const hitosFiltrados = filtrarHitosAvance(hitos, hitoSeleccionado, hitoDesde, hitoHasta, filtro);

    if (hitosFiltrados.length === 0) continue;

    if (y > 170) {
      doc.addPage();
      agregarLogo(doc);
      y = 15;
    }

    doc.setFontSize(12);
    doc.setFont(undefined, "bold");
    doc.text(materia?.nombre ?? "Materia", 14, y);
    doc.setFont(undefined, "normal");
    y += 2;

    const rows = hitosFiltrados.map((h) => [
      h.hito,
      h.cumplio ? "Entregado" : "Pendiente",
      h.fecha_registro
        ? new Date(h.fecha_registro).toLocaleDateString("es-MX")
        : "-",
    ]);

    autoTable(doc, {
      startY: y,
      head: [["Hito", "Estado", "Fecha"]],
      body: rows,
      theme: "grid",
      styles: { fontSize: 9, cellPadding: 2 },
      headStyles: { fillColor: [30, 30, 30] },
      margin: { left: 14, right: 14 },
    });

    y = doc.lastAutoTable.finalY + 8;
  }

  const nombreRango =
    hitoSeleccionado === "rango"
      ? `${hitoDesde}_a_${hitoHasta}`.replace(/\s+/g, "_")
      : hitoSeleccionado;
  doc.save(`Avance_${alumnoNombre.replace(/\s+/g, "_")}_${nombreRango}_${filtro}.pdf`);
}

/* ------------------------------------------------------------------ */
/*  PDF: Matriz general                                                */
/* ------------------------------------------------------------------ */

const COLORES_GRUPO = [
  [255, 255, 255],
  [219, 234, 254],
  [254, 243, 199],
  [220, 252, 231],
  [252, 231, 243],
];

export function generarPDFMatriz({ grupos, hitos }) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  agregarLogo(doc);

  doc.setFontSize(16);
  doc.text("Matriz General de Avance", 14, 15);
  doc.setFontSize(11);
  doc.text(`Fecha: ${fechaStr()}`, 14, 22);

  const head = [["Alumno", "Materia", ...hitos]];

  const rows = [];
  const rowStyles = [];

  grupos.forEach((grupo, grupoIdx) => {
    const color = COLORES_GRUPO[grupoIdx % COLORES_GRUPO.length];
    grupo.filas.forEach((fila) => {
      const celdas = fila.celdas.map((c) => (c?.cumplio ? "X" : ""));
      rows.push([grupo.alumno.nombre, fila.materiaNombre, ...celdas]);
      rowStyles.push({ fillColor: color });
    });
  });

  autoTable(doc, {
    startY: 28,
    head,
    body: rows,
    theme: "grid",
    styles: { fontSize: 7, cellPadding: 1.5, halign: "center" },
    headStyles: { fillColor: [30, 30, 30], fontSize: 7 },
    columnStyles: {
      0: { halign: "left", cellWidth: 45 },
      1: { halign: "left", cellWidth: 40 },
    },
    margin: { left: 14, right: 14 },
    didParseCell: (data) => {
      if (data.section === "body" && data.row.index < rowStyles.length) {
        const color = rowStyles[data.row.index].fillColor;
        data.cell.styles.fillColor = color;
      }
    },
  });

  doc.save(`Matriz_General_${new Date().toISOString().slice(0, 10)}.pdf`);
}

/* ------------------------------------------------------------------ */
/*  PDF: Horario escolar                                               */
/* ------------------------------------------------------------------ */

export function generarPDFHorario({ grid, dias, bloques }) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  agregarLogo(doc);

  doc.setFontSize(16);
  doc.text("Horario escolar", 14, 15);
  doc.setFontSize(11);
  doc.text(`Fecha: ${fechaStr()}`, 14, 22);

  const hoy = new Date().getDay();
  const diaHoy = hoy >= 1 && hoy <= 5 ? hoy - 1 : -1;

  const rows = bloques.map((bloque, bIdx) => [
    `${bloque.inicio} – ${bloque.fin}`,
    ...dias.map((_, dIdx) => grid?.[bIdx]?.[dIdx] || ""),
  ]);

  autoTable(doc, {
    startY: 28,
    head: [["Hora", ...dias]],
    body: rows,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 3, halign: "center", valign: "middle" },
    headStyles: { fillColor: [30, 30, 30] },
    columnStyles: {
      0: { halign: "left", cellWidth: 45, fontStyle: "bold" },
    },
    margin: { left: 14, right: 14 },
    didParseCell: (data) => {
      if (diaHoy < 0 || data.column.index !== diaHoy + 1) return;
      if (data.section === "head") {
        data.cell.styles.fillColor = [59, 130, 246];
        data.cell.styles.textColor = [255, 255, 255];
      } else if (data.section === "body") {
        data.cell.styles.fillColor = [219, 234, 254];
      }
    },
  });

  doc.save(`Horario_${new Date().toISOString().slice(0, 10)}.pdf`);
}

/* ------------------------------------------------------------------ */
/*  PDF: Boleta de calificaciones                                      */
/* ------------------------------------------------------------------ */

const NOTA_MINIMA = 70;

function dibujarBoleta(doc, { alumnoNombre, filas, promedio, fecha, pagina = 1, totalPaginas = 1 }) {
  const margen = 16;
  const derecha = 194;

  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, 210, 297, "F");

  doc.addImage(logoBase64, "JPEG", margen - 4, 8, 28, 28);

  doc.setFont("Montserrat", "bold");
  doc.setFontSize(15.5);
  doc.setCharSpace(0.4);
  doc.setTextColor(...TINTA);
  doc.text(ESCUELA.toUpperCase(), margen + 28, 18);

  doc.setFont("Montserrat", "normal");
  doc.setCharSpace(0.2);
  doc.setFontSize(8.5);
  doc.setTextColor(...CARMESI);
  doc.text(LEYENDA, margen + 28, 24.5);

  doc.setFont("Montserrat", "bold");
  doc.setCharSpace(0.2);
  doc.setFontSize(11.5);
  doc.setTextColor(...TINTA);
  doc.text("Boleta de calificaciones", derecha, 17.5, { align: "right" });

  doc.setFont("Montserrat", "normal");
  doc.setCharSpace(0.5);
  doc.setFontSize(8);
  doc.setTextColor(...GRIS);
  doc.text(`Ciclo escolar ${CICLO_ESCOLAR}`, derecha, 23.5, { align: "right" });
  doc.setCharSpace(0);

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.8);
  doc.line(margen, 35, derecha, 35);
  doc.setDrawColor(...CARMESI);
  doc.setLineWidth(0.35);
  doc.line(margen, 37, derecha, 37);

  doc.setFont("Montserrat", "bold");
  doc.setCharSpace(1.3);
  doc.setFontSize(6.8);
  doc.setTextColor(...GRIS);
  doc.text("ALUMNO", margen, 45);
  doc.text("EMITIDA EL", derecha, 45, { align: "right" });

  doc.setCharSpace(0.1);
  doc.setFont("Montserrat", "bold");
  doc.setFontSize(14);
  doc.setTextColor(...TINTA);
  doc.text(alumnoNombre, margen, 52);

  doc.setFont("Montserrat", "normal");
  doc.setFontSize(9.5);
  doc.text(fecha, derecha, 52, { align: "right" });
  doc.setCharSpace(0);

  doc.setDrawColor(...FILETE);
  doc.setLineWidth(0.3);
  doc.line(margen, 56, derecha, 56);

  const cuerpo = filas.map((f) => [
    f.materia,
    f.calificacion != null ? f.calificacion.toFixed(1) : "—",
  ]);
  if (cuerpo.length === 0) {
    cuerpo.push([
      {
        content: "Sin calificaciones registradas",
        colSpan: 2,
        styles: { halign: "center", fontStyle: "italic", textColor: GRIS },
      },
      "",
    ]);
  }

  autoTable(doc, {
    startY: 62,
    margin: { left: margen, right: margen },
    head: [["MATERIA", "CALIFICACIÓN FINAL"]],
    body: cuerpo,
    theme: "plain",
    styles: {
      font: "Montserrat",
      fontSize: 9.5,
      cellPadding: 3,
      textColor: TINTA,
      lineWidth: 0,
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 7.8,
      cellPadding: 3,
      halign: "left",
    },
    columnStyles: {
      0: { halign: "left" },
      1: { halign: "right", cellWidth: 46, font: "Montserrat", fontStyle: "bold", fontSize: 11 },
    },
    didParseCell: (data) => {
      if (data.section === "head" && data.column.index === 1) data.cell.styles.halign = "right";
      if (data.section === "body") {
        if (data.row.index % 2 === 1) data.cell.styles.fillColor = FONDO_ALT;
        if (data.column.index === 1) {
          const valor = filas[data.row.index]?.calificacion;
          if (valor != null && valor < NOTA_MINIMA) data.cell.styles.textColor = CARMESI;
        }
      }
    },
    didDrawCell: (data) => {
      if (data.section !== "body") return;
      doc.setDrawColor(...FILETE);
      doc.setLineWidth(0.15);
      doc.line(
        data.cell.x,
        data.cell.y + data.cell.height,
        data.cell.x + data.cell.width,
        data.cell.y + data.cell.height
      );
    },
  });

  const y = doc.lastAutoTable.finalY + 9;

  const panelX = derecha - 64;
  doc.setFillColor(...FONDO_ALT);
  doc.rect(panelX, y, 64, 25, "F");
  doc.setFillColor(...CARMESI);
  doc.rect(panelX, y, 64, 0.8, "F");

  doc.setFont("Montserrat", "bold");
  doc.setCharSpace(1.2);
  doc.setFontSize(6.6);
  doc.setTextColor(...GRIS);
  doc.text("PROMEDIO GENERAL", panelX + 32, y + 7, { align: "center" });

  doc.setCharSpace(0);
  doc.setFont("Montserrat", "bold");
  doc.setFontSize(24);
  doc.setTextColor(...TINTA);
  doc.text(promedio != null ? promedio.toFixed(1) : "—", panelX + 32, y + 19, { align: "center" });

  doc.setFont("Montserrat", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...GRIS);
  doc.text("Escala 0 – 100", margen, y + 10);
  doc.text(`Mínima aprobatoria: ${NOTA_MINIMA}`, margen, y + 14.5);

  if (filas.length > 0 && filas.some((f) => f.calificacion == null)) {
    doc.setFont("Montserrat", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...GRIS);
    doc.text("— sin calificación registrada", margen, y + 19);
  }

  const panelFin = y + 25;
  const firmaY = 252;
  const docentesY = Math.min(
    Math.max((panelFin + firmaY) / 2 - 13, panelFin + 22),
    firmaY - 40
  );

  doc.setFont("Montserrat", "bold");
  doc.setCharSpace(1.3);
  doc.setFontSize(6.8);
  doc.setTextColor(...GRIS);
  doc.text("PLANTA DOCENTE", margen, docentesY);

  doc.setCharSpace(0.1);
  doc.setFont("Montserrat", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(...TINTA);
  DOCENTES_BOLETA.forEach((nombre, i) => {
    doc.text(nombre, margen, docentesY + 7 + i * 6.2);
  });

  doc.setDrawColor(...TINTA);
  doc.setLineWidth(0.4);
  doc.line(margen + 6, firmaY, margen + 66, firmaY);
  doc.line(derecha - 66, firmaY, derecha - 6, firmaY);

  doc.setFont("Montserrat", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...GRIS);
  doc.text("Docente", margen + 36, firmaY + 5.5, { align: "center" });

  doc.setFont("Montserrat", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...TINTA);
  doc.text(DIRECTORA, derecha - 36, firmaY + 5, { align: "center" });
  doc.setFont("Montserrat", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...GRIS);
  doc.text("Dirección", derecha - 36, firmaY + 10, { align: "center" });

  const pieY = 282;
  doc.setDrawColor(...FILETE);
  doc.setLineWidth(0.3);
  doc.line(margen, pieY, derecha, pieY);
  doc.setFont("Montserrat", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...GRIS);
  doc.setCharSpace(0.4);
  doc.text(`${ESCUELA} · Ciclo escolar ${CICLO_ESCOLAR}`, margen, pieY + 5);
  doc.text(`Página ${pagina} de ${totalPaginas}`, derecha, pieY + 5, { align: "right" });
  doc.setCharSpace(0);
}

const sinAcentos = (texto) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function crearDocumentoBoletas({ boletas, fecha = fechaStr() }) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  registrarFuentes(doc);
  boletas.forEach((boleta, i) => {
    if (i > 0) doc.addPage();
    dibujarBoleta(doc, {
      alumnoNombre: boleta.alumnoNombre,
      filas: boleta.filas,
      promedio: boleta.promedio,
      fecha,
      pagina: i + 1,
      totalPaginas: boletas.length,
    });
  });
  return doc;
}

export function generarPDFBoleta({ alumnoNombre, filas, promedio, fecha = fechaStr() }) {
  const doc = crearDocumentoBoletas({
    boletas: [{ alumnoNombre, filas, promedio }],
    fecha,
  });

  const nombre = sinAcentos(alumnoNombre).replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "");
  doc.save(`Boleta_${nombre}_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function generarPDFBoletas({ boletas, fecha = fechaStr() }) {
  const doc = crearDocumentoBoletas({ boletas, fecha });
  doc.save(`Boletas_Instituto_Magnolias_${new Date().toISOString().slice(0, 10)}.pdf`);
}

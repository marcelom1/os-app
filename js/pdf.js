// Geração do PDF da Ordem de Serviço (no próprio aparelho, sem internet).
import { nativo, compartilharArquivo } from './nativo.js';
import { calcItem, totaisOS, moeda, decimal, dataBR, numeroOS } from './calc.js';

const COR = [122, 62, 101];

export async function gerarPDF(os, cliente, emp) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const L = 12, R = 198, W = R - L;
  let y = 12;

  // Cabeçalho: logo, título, dados de pagamento
  let xTexto = L;
  if (emp.logo) {
    try {
      const dim = await tamanhoImagem(emp.logo);
      const h = 26, w = Math.min(40, (dim.w / dim.h) * h);
      doc.addImage(emp.logo, formato(emp.logo), L, y, w, h);
      xTexto = L + w + 6;
    } catch { /* logo inválido: ignora */ }
  }
  doc.setTextColor(...COR);
  doc.setFont('helvetica', 'bold').setFontSize(20);
  doc.text(emp.titulo || 'Ordem de serviço', xTexto, y + 8);
  // Dados da prestadora (Ajustes → Seus dados) e dados de pagamento
  const larg = R - 48 - xTexto;
  let yt = y + 14;
  const linha = (txt, negrito = false) => {
    if (!txt) return;
    doc.setFont('helvetica', negrito ? 'bold' : 'normal').setFontSize(9).setTextColor(negrito ? 40 : 70);
    const l = doc.splitTextToSize(txt, larg);
    doc.text(l, xTexto, yt); yt += l.length * 3.9;
  };
  const nome = emp.razaoSocial || '';
  linha([nome, emp.nomeFantasia && emp.nomeFantasia !== nome ? `(${emp.nomeFantasia})` : ''].filter(Boolean).join(' '), true);
  linha(emp.documento ? `${emp.documento.length > 14 ? 'CNPJ' : 'CPF'}: ${emp.documento}` : '');
  const cidadeP = [emp.municipio, emp.estado].filter(Boolean).join('/');
  linha([[emp.endereco, emp.bairro].filter(Boolean).join(' - '), cidadeP, emp.cep ? 'CEP ' + emp.cep : ''].filter(Boolean).join(' · '));
  linha([emp.telefone, emp.email].filter(Boolean).join(' · '));
  if (emp.pagamento) { yt += nome ? 1.2 : 0; linha(emp.pagamento); }

  // Caixa com número e data
  doc.setDrawColor(...COR).setLineWidth(0.4);
  doc.roundedRect(R - 44, y, 44, 26, 2, 2);
  doc.setFontSize(8.5).setTextColor(110);
  doc.text('Número OS', R - 22, y + 6, { align: 'center' });
  doc.setFont('helvetica', 'bold').setFontSize(16).setTextColor(...COR);
  doc.text(numeroOS(os.numero), R - 22, y + 13.5, { align: 'center' });
  doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(110);
  doc.text('Data', R - 22, y + 19, { align: 'center' });
  doc.setFontSize(10).setTextColor(30);
  doc.text(dataBR(os.data), R - 22, y + 24, { align: 'center' });
  y = Math.max(y + 34, yt + 4);

  // Dados do cliente
  const c = cliente || {};
  const cidade = [c.municipio, c.estado].filter(Boolean).join(' / ');
  doc.autoTable({
    startY: y,
    margin: { left: L, right: 210 - R },
    theme: 'plain',
    styles: { fontSize: 9.5, cellPadding: { top: 1.2, bottom: 1.2, left: 2, right: 2 }, textColor: 30 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 22, textColor: 90 }, 1: { cellWidth: 'auto' }, 2: { fontStyle: 'bold', cellWidth: 19, textColor: 90 }, 3: { cellWidth: 62 } },
    head: [[{ content: 'Cliente', colSpan: 4, styles: { fillColor: COR, textColor: 255, fontStyle: 'bold' } }]],
    body: [
      ['Nome:', c.razaoSocial || '', 'Telefone:', c.telefone || ''],
      ['CPF/CNPJ:', c.documento || '', 'E-mail:', c.email || ''],
      ['Endereço:', c.endereco || '', 'Bairro:', c.bairro || ''],
      ['Cidade:', cidade, 'CEP:', c.cep || ''],
    ],
    tableLineColor: COR, tableLineWidth: 0.3,
  });
  y = doc.lastAutoTable.finalY + 6;

  // Serviços
  const t = totaisOS(os);
  const linhas = (os.itens || []).map(it => {
    const k = calcItem(it);
    return [
      it.servicoNome || '',
      it.complemento || '',
      decimal(it.quant) + (it.porHora ? ' h' : ''),
      decimal(it.faixa),
      k.metragem ? decimal(k.metragem) : '',
      Number(it.valorMetro) ? moeda(it.valorMetro) : '',
      Number(it.valorUnit) ? moeda(it.valorUnit) : '',
      k.total ? moeda(k.total) : '',
    ];
  });
  doc.autoTable({
    startY: y,
    margin: { left: L, right: 210 - R },
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 1.8, lineColor: [200, 190, 196], lineWidth: 0.2, textColor: 30, valign: 'middle' },
    headStyles: { fillColor: COR, textColor: 255, fontStyle: 'bold', halign: 'center', fontSize: 8 },
    footStyles: { fillColor: [244, 233, 240], textColor: [60, 30, 50], fontStyle: 'bold' },
    head: [
      [{ content: 'Serviços executados', colSpan: 8, styles: { halign: 'left' } }],
      ['Serviço', 'Complemento', 'Quant.', 'Faixa', 'Total metragem', 'Valor metro', 'Valor unitário', 'Valor total'],
    ],
    body: linhas.length ? linhas : [['', '', '', '', '', '', '', '']],
    foot: [[
      { content: 'TOTAIS', colSpan: 2 },
      decimal(t.quant), '', t.metragem ? decimal(t.metragem) : '', '', '', moeda(t.total),
    ]],
    columnStyles: {
      0: { cellWidth: 30 }, 1: { cellWidth: 'auto' },
      2: { halign: 'right', cellWidth: 14 }, 3: { halign: 'right', cellWidth: 12 },
      4: { halign: 'right', cellWidth: 18 }, 5: { halign: 'right', cellWidth: 19 },
      6: { halign: 'right', cellWidth: 23 }, 7: { halign: 'right', cellWidth: 25 },
    },
    didParseCell(d) {
      if (d.section === 'foot' && d.column.index >= 2) d.cell.styles.halign = 'right';
    },
    showFoot: 'lastPage',
  });
  y = doc.lastAutoTable.finalY + 6;

  if (os.observacoes) {
    const txt = doc.splitTextToSize(os.observacoes, W);
    if (y + 8 + txt.length * 4.5 > 285) { doc.addPage(); y = 15; }
    doc.setFont('helvetica', 'bold').setFontSize(10).setTextColor(...COR);
    doc.text('Observações', L, y);
    doc.setFont('helvetica', 'normal').setFontSize(9.5).setTextColor(30);
    doc.text(txt, L, y + 5);
  }

  // Rodapé com página
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFontSize(8).setTextColor(140);
    doc.text(`OS ${numeroOS(os.numero)} — página ${i} de ${n}`, R, 290, { align: 'right' });
  }
  return doc;
}

export function nomeArquivo(os, cliente) {
  const nome = (cliente?.nomeFantasia || cliente?.razaoSocial || 'cliente')
    .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '');
  return `OS_${numeroOS(os.numero)}_${nome}.pdf`;
}

// Compartilha (celular: WhatsApp, e-mail...) ou baixa (computador).
export async function compartilharOuBaixar(doc, arquivo) {
  if (nativo()) return compartilharArquivo(arquivo, doc.output('datauristring').split(',')[1], arquivo);
  const blob = doc.output('blob');
  const file = new File([blob], arquivo, { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [file], title: arquivo }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = arquivo;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function abrirPDF(doc) {
  // No app Android não há aba nova: abre a tela do Android para escolher o leitor de PDF
  if (nativo()) return compartilharOuBaixar(doc, 'Ordem_de_servico.pdf');
  const url = URL.createObjectURL(doc.output('blob'));
  window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function formato(dataUrl) {
  return /^data:image\/jpe?g/i.test(dataUrl) ? 'JPEG' : 'PNG';
}
function tamanhoImagem(src) {
  return new Promise((ok, erro) => {
    const img = new Image();
    img.onload = () => ok({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = erro;
    img.src = src;
  });
}

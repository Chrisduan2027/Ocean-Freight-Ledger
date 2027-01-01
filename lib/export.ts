/**
 * CSV 导出工具（UTF-8 带 BOM，Excel 可直接双击打开中文不乱码）
 */
export function csvEscapeCell(value: unknown): string {
  if (value === null || value === undefined) return '""'
  let s = String(value)
  // Prevent Excel formula injection on user-supplied text
  if (/^[=+\-@]/.test(s)) s = "'" + s
  // Escape double quotes
  s = s.replace(/"/g, '""')
  return `"${s}"`
}

export function buildCsvContent(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(csvEscapeCell).join(',')
  const bodyLines = rows.map(r => r.map(csvEscapeCell).join(','))
  return '﻿' + [headerLine, ...bodyLines].join('\r\n')
}

export function downloadCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const content = buildCsvContent(headers, rows)
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function todayFilename(prefix: string): string {
  const d = new Date()
  const dateStr = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
  return `${prefix}_${dateStr}.csv`
}

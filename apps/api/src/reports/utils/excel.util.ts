import ExcelJS from 'exceljs';

export async function createExcelFile(
  sheetName: string,
  headers: string[],
  rows: unknown[][],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(sheetName);

  worksheet.addRow(headers);

  for (const row of rows) {
    worksheet.addRow(row);
  }

  worksheet.getRow(1).font = {
    bold: true,
  };

  worksheet.views = [
    {
      state: 'frozen',
      ySplit: 1,
    },
  ];

  for (let index = 1; index <= worksheet.columnCount; index++) {
    const column = worksheet.getColumn(index);

    let maxLength = 10;

    column.eachCell({ includeEmpty: true }, (cell) => {
      const cellText = cell.text;

      if (cellText) {
        maxLength = Math.max(maxLength, cellText.length);
      }
    });

    column.width = Math.min(maxLength + 2, 40);
  }

  const buffer = await workbook.xlsx.writeBuffer();

  return Buffer.from(buffer);
}

// The hiring page and media kit share the daily audience publication.
(() => {
  const { source, snapshot } = document.currentScript.dataset;
  const fields = Array.from(document.querySelectorAll('[data-kit-account]'));
  const format = count => (count / 10000).toFixed(1) + '만';
  const displayDate = date => date.replace(/-/g, '.');

  async function refreshAudience() {
    try {
      const response = await fetch(source, { cache: 'no-cache' });
      if (!response.ok) return;
      const data = await response.json();
      const rows = fields.map(field => {
        const channel = field.dataset.kitAccount;
        const date = data.observedOn ? data.observedOn[channel] : data.asOf;
        return { field, date, count: data.followers[channel] };
      });
      // Retain the complete dated HTML snapshot if any channel is missing or older.
      if (!rows.every(({ date, count }) =>
        typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= snapshot &&
        Number.isSafeInteger(count) && count > 0)) return;

      const dates = rows.map(row => row.date).sort();
      const first = dates[0], last = dates[dates.length - 1];
      const observed = first === last ? displayDate(last) : displayDate(first) + '–' + displayDate(last);
      const total = rows.reduce((sum, row) => sum + row.count, 0);
      for (const { field, date, count } of rows) {
        field.textContent = format(count);
        field.title = displayDate(date) + ' 기준 ' + count.toLocaleString('ko-KR') + '명';
      }
      for (const field of document.querySelectorAll('[data-kit-total]')) field.textContent = format(total);
      for (const field of document.querySelectorAll('[data-kit-date]')) field.textContent = observed;
    } catch {
      // The page already includes the last verified counts and observation date.
    }
  }

  refreshAudience();
})();

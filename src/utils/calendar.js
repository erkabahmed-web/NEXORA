export const ethiopianMonths = [
  'መስከረም', 'ጥቅምት', 'ህዳር', 'ታህሳስ', 'ጥር', 'የካቲት',
  'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ', 'ሐምሌ', 'ነሐሴ', 'ጳጉሜ'
];

function toJdn(year, month, day) {
  const a = Math.floor((14 - month) / 12);
  const adjustedYear = year + 4800 - a;
  const adjustedMonth = month + 12 * a - 3;
  return day + Math.floor((153 * adjustedMonth + 2) / 5) + 365 * adjustedYear +
    Math.floor(adjustedYear / 4) - Math.floor(adjustedYear / 100) +
    Math.floor(adjustedYear / 400) - 32045;
}

export function gregorianToEthiopian(date) {
  const target = toJdn(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const anchor = toJdn(2026, 9, 11);
  let offset = target - anchor;
  let year = 2019;

  if (offset >= 0) {
    let month = 1;
    let day = 1 + offset;
    while (true) {
      const monthLength = month === 13 ? (year % 4 === 3 ? 6 : 5) : 30;
      if (day <= monthLength) return { year, month, day };
      day -= monthLength;
      month += 1;
      if (month > 13) {
        month = 1;
        year += 1;
      }
    }
  }

  let month = 1;
  let day = 1;
  offset = anchor - target;
  while (offset > 0) {
    if (day === 1) {
      month -= 1;
      if (month < 1) {
        month = 13;
        year -= 1;
      }
      day = month === 13 ? (year % 4 === 3 ? 6 : 5) : 30;
    }
    day -= 1;
    offset -= 1;
  }
  return { year, month, day };
}

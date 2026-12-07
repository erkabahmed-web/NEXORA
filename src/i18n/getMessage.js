export function getMessage(resource, key) {
  const parts = key.split('.');
  let value = resource;
  let index = 0;
  while (index < parts.length) {
    if (!value || typeof value !== 'object') return undefined;
    let matched = false;
    for (let end = parts.length; end > index; end -= 1) {
      const part = parts.slice(index, end).join('.');
      if (Object.prototype.hasOwnProperty.call(value, part)) {
        value = value[part];
        index = end;
        matched = true;
        break;
      }
    }
    if (!matched) return undefined;
  }
  return value;
}

// Cuentas que pidieron una app más simple: sólo Biblioteca, Buscar y Perfil
const SIMPLE_UIDS = ['GvikZtqXEvUquvfvQ5bY57RIBl32']

export const SIMPLE_HIDDEN_TABS = ['social', 'bookfree', 'messages']

export function hiddenTabsFor(uid) {
  return SIMPLE_UIDS.includes(uid) ? SIMPLE_HIDDEN_TABS : []
}

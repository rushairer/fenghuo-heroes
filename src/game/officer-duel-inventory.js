// Optional explicit runtime labels; not original weapon identities or effects.
// An absent inventory is unknown; an explicit empty inventory is known empty.
export function validOfficerDuelInventory(value){
  return Array.isArray(value)&&value.length<=128&&
    Array.from(value).every(label=>typeof label==='string'&&label.length>0&&
      label.length<=64&&label.trim()===label&&!/[\u0000-\u001f\u007f]/.test(label))&&
    new Set(value).size===value.length
}
export function officerDuelInventory(row){
  return row&&Object.hasOwn(row,'duelWeaponInventory')&&validOfficerDuelInventory(row.duelWeaponInventory)
    ?Object.freeze([...row.duelWeaponInventory]):null
}

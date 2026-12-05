export interface InkSlotBaseAttributes {
  id?: string;
}

declare global {
  interface SlotBaseAttributes extends InkSlotBaseAttributes {}
}

// Mirrors SeedEquipment.kt / firestore/equipment.seed.json in the Android app.
import { boxId } from "./validators";

const BOXES = [
  [1, "Epson LCD Projector", "Audio Visual"],
  [2, "Wireless Microphone Set", "Audio Visual"],
  [3, "Portable Bluetooth Speaker", "Audio Visual"],
  [4, "Dell Laptop", "IT Equipment"],
  [5, "HDMI Cable", "Accessories"],
  [6, "Extension Cord", "Accessories"],
  [7, "DSLR Camera", "Audio Visual"],
  [8, "Camera Tripod", "Accessories"],
  [9, "Android Tablet", "IT Equipment"],
  [10, "Portable Printer", "IT Equipment"],
];

/** Shape of a brand-new, available box (accepted by the borrower create rule). */
export const newBoxDoc = (name, category, boxNumber) => ({
  name,
  category,
  boxNumber: Number(boxNumber),
  status: "available",
  borrowedBy: "",
  borrowedByName: "",
  borrowedAt: 0,
  dueAt: 0,
});

export const SEED_EQUIPMENT = BOXES.map(([n, name, category]) => ({
  id: boxId(n),
  ...newBoxDoc(name, category, n),
}));

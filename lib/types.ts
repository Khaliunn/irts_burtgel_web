export type AngleLabel = "front" | "left_profile" | "right_profile" | "looking_up";

export interface CaptureAngle {
  id: AngleLabel;
  label: string;
  instruction: string;
  icon: string;
}

export interface FaceDataset {
  id?: string;
  userId: string;
  userName: string;
  imageUrl: string;
  angleLabel: AngleLabel;
  timestamp: Date;
}

export const CAPTURE_ANGLES: CaptureAngle[] = [
  {
    id: "front",
    label: "Урд талаас",
    instruction: "Камер руу шууд хар",
    icon: "👤"
  },
  {
    id: "left_profile",
    label: "Зүүн профайл",
    instruction: "Толгойгоо зүүн тийш эргүүл",
    icon: "👈"
  },
  {
    id: "right_profile",
    label: "Баруун профайл", 
    instruction: "Толгойгоо баруун тийш эргүүл",
    icon: "👉"
  },
  {
    id: "looking_up",
    label: "Дээш харах",
    instruction: "Толгойгоо бага зэрэг дээш өргө",
    icon: "👆"
  }
];

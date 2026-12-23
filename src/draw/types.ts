export type Participant = {
  id: string;
  label: string;
  status: "waiting" | "won";
};

export type Prize = {
  id: string;
  name: string;
  total: number;
  remaining: number;
};

export type Slot = { kind: "prize"; prizeId: string } | { kind: "blank" };

export type DrawRecord = {
  round: number;
  participantId: string;
  prizeId: string | null;
  drawnAt: string;
  receivedAt: string | null;
};

export type DrawState = {
  phase: "setup" | "drawing" | "finished";
  participants: Participant[];
  queue: string[];
  prizes: Prize[];
  slots: Slot[];
  pending: { slotIndex: number } | null;
  records: DrawRecord[];
};

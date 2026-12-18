// Shared types for the Store abstraction (Store, RawMed, RawAdherence, CreateMedInput).

// What an entry is. Absent on records saved before the split; read as "medication".
export type ItemKind = "medication" | "supplement";
export type CreateMedInput = {
  name: string;
  dosage: string;
  frequency: string;
  // timeHHmm stays as the primary/first dose time for sorting + backward compat;
  // times holds every dose time for the day (1 for "once", 2 for "twice", etc.).
  timeHHmm: string;
  times?: string[];
  timeOfDayISO: string;
  note?: string;
  notify?: boolean;
  kind?: ItemKind;
  // Taken only when needed: no scheduled doses, reminders or "missed" days.
  asNeeded?: boolean;
  // Last day of a course (YYYY-MM-DD, inclusive). Nothing is scheduled after it.
  endDate?: string;
};

export type RawMed = {
  id: string;
  userId: string;
  name: string;
  dosage: string;
  frequency: string;
  timeHHmm: string;
  times?: string[];
  timeOfDayISO: string;
  note?: string;
  notify?: boolean;
  kind?: ItemKind;
  asNeeded?: boolean;
  endDate?: string;
  createdAt: string;
};

export type RawAdherence = {
  medId: string;
  date: string;
  // Which dose this record is for (HH:mm). Absent on legacy per-day records,
  // which are still counted in day-level aggregates.
  time?: string;
  taken: boolean;
  takenAtISO?: string;
};

export interface Store {
  readonly kind: "local" | "cloud";
  meds: {
    list(): Promise<RawMed[]>;
    get(id: string): Promise<RawMed>;
    create(input: CreateMedInput): Promise<RawMed>;
    update(id: string, patch: Partial<CreateMedInput>): Promise<RawMed>;
    remove(id: string): Promise<void>;
  };
  adherence: {
    listForDate(date: string): Promise<RawAdherence[]>;
    listForWindow(from: string, to: string): Promise<RawAdherence[]>;
    setTaken(input: { medId: string; date: string; time?: string; taken: boolean }): Promise<void>;
  };
}

import React, { useState, useEffect } from "react"
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import api from "../services/api"

interface TeacherPreferenceProps {
  teacher: {
    id: number
    name: string
    preferred_slots?: Record<string, number[]>
  }
  trigger?: React.ReactNode
  onSaved?: () => void
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
const PERIODS = [1, 2, 3, 4, 5, 6]
const PERIOD_TIMINGS = {
  1: "08:00–09:30",
  2: "09:30–11:00",
  3: "11:00–12:30",
  4: "12:30–14:00",
  5: "14:00–15:30",
  6: "15:30–17:00",
}

// ...existing code...


const ROOMS = {
  "New Block": ["r1", "r2", "l1", "l2", "l3"],
  "Old Block": ["r3", "r4", "r5", "r6", "r7", "r8", "r9"],
};

export default function TeacherPreferences({ teacher, trigger, onSaved }: TeacherPreferenceProps) {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<Record<string, number[]>>({});
  const [roomPrefs, setRoomPrefs] = useState<Record<string, Record<number, string[]>>>({});
  const [saving, setSaving] = useState(false);
  const [allPrefs, setAllPrefs] = useState<any[]>([]);

  useEffect(() => {
    if (teacher?.preferred_slots) {
      setPrefs({ ...teacher.preferred_slots });
    }
  }, [teacher]);

  useEffect(() => {
    if (open) {
      api.get("/teachers/").then(res => setAllPrefs(res.data)).catch(() => setAllPrefs([]));
    }
  }, [open]);

  function isRoomBooked(dayIndex: number, period: number, room: string, currentTeacherId: number) {
    return allPrefs.some(t =>
      t.id !== currentTeacherId &&
      t.preferred_rooms &&
      t.preferred_rooms[dayIndex] &&
      t.preferred_rooms[dayIndex][period] &&
      t.preferred_rooms[dayIndex][period].includes(room)
    );
  }

  const toggleSlot = (dayIndex: number, period: number) => {
    setPrefs((prev) => {
      const key = dayIndex.toString();
      const list = prev[key] ? [...prev[key]] : [];
      const idx = list.indexOf(period);
      if (idx >= 0) {
        list.splice(idx, 1);
      } else {
        list.push(period);
      }
      const newPrefs = { ...prev };
      if (list.length === 0) {
        delete newPrefs[key];
      } else {
        newPrefs[key] = list;
      }
      return newPrefs;
    });
  };

  const toggleRoom = (dayIndex: number, period: number, room: string) => {
    setRoomPrefs((prev) => {
      const dayKey = dayIndex.toString();
      const periodRooms = prev[dayKey]?.[period] ? [...prev[dayKey][period]] : [];
      const idx = periodRooms.indexOf(room);
      if (idx >= 0) {
        periodRooms.splice(idx, 1);
      } else {
        periodRooms.push(room);
      }
      const newDayPrefs = { ...(prev[dayKey] || {}) };
      if (periodRooms.length === 0) {
        delete newDayPrefs[period];
      } else {
        newDayPrefs[period] = periodRooms;
      }
      const newPrefs = { ...prev };
      if (Object.keys(newDayPrefs).length === 0) {
        delete newPrefs[dayKey];
      } else {
        newPrefs[dayKey] = newDayPrefs;
      }
      return newPrefs;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.patch(`/teachers/${teacher.id}/`, { preferred_slots: prefs, preferred_rooms: roomPrefs });
      onSaved && onSaved();
      setOpen(false);
    } catch (err) {
      console.error("Failed to save preferences", err);
      alert("Failed to save preferences");
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    if (!confirm("Clear all preferred slots for this teacher?")) return;
    setSaving(true);
    try {
      await api.patch(`/teachers/${teacher.id}/`, { preferred_slots: {}, preferred_rooms: {} });
      setPrefs({});
      setRoomPrefs({});
      onSaved && onSaved();
    } catch (err) {
      console.error("Failed to clear preferences", err);
      alert("Failed to clear preferences");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger || <Button variant="outline" size="sm">Prefs</Button>}</DialogTrigger>
      <DialogContent className="max-w-2xl w-full p-2 sm:p-6" style={{ maxHeight: '80vh', overflowY: 'auto' }}>
        <DialogHeader>
          <DialogTitle className="text-base sm:text-lg">Preferences – {teacher.name}</DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">Select the day/period slots this teacher prefers. Leaving all unchecked means no preference (fully flexible).</DialogDescription>
        </DialogHeader>
        <div className="overflow-x-auto" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
          <table className="w-full text-xs sm:text-sm border min-w-[600px]">
            <thead>
              <tr>
                <th className="p-1 sm:p-2 border" />
                {PERIODS.map((p) => (
                  <th key={p} className="p-1 sm:p-2 border text-center">
                    <div className="font-semibold text-blue-700 text-xs sm:text-sm">{PERIOD_TIMINGS[p as keyof typeof PERIOD_TIMINGS]}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DAYS.map((day, dIdx) => {
                return (
                  <tr key={day}>
                    <td className="p-1 sm:p-2 border font-medium whitespace-nowrap">{day}</td>
                    {PERIODS.map((p) => {
                      const checked = prefs[dIdx]?.includes(p) ?? false;
                      return (
                        <td key={p} className="p-1 sm:p-2 border text-center align-top">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSlot(dIdx, p)}
                          />
                          <div className="mt-1 sm:mt-2 space-y-1">
                            {Object.entries(ROOMS).map(([block, rooms]) => {
                              return (
                                <div key={block}>
                                  <div className="text-[10px] sm:text-xs font-semibold text-gray-500">{block}</div>
                                  <div className="flex flex-wrap gap-1">
                                    {rooms.map((room) => {
                                      return (
                                        <label key={room} className="inline-flex items-center text-[10px] sm:text-xs">
                                          <input
                                            type="checkbox"
                                            checked={roomPrefs[dIdx]?.[p]?.includes(room) ?? false}
                                            onChange={() => toggleRoom(dIdx, p, room)}
                                            className="mr-1"
                                            disabled={isRoomBooked(dIdx, p, room, teacher.id)}
                                          />
                                          {room}
                                        </label>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <DialogFooter className="pt-4 flex flex-wrap gap-2 justify-end">
          <Button type="button" variant="destructive" onClick={handleClear} disabled={saving}>Clear</Button>
          <DialogClose asChild>
            <Button type="button" variant="ghost">Cancel</Button>
          </DialogClose>
          <Button type="button" onClick={handleSave} disabled={saving}>{saving ? "Saving..." : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
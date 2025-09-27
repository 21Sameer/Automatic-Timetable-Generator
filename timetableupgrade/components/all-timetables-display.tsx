"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Clock, Calendar } from "lucide-react"
import ExportButtons from "./export-buttons"
import api from "../services/api"

interface TimetableEntry {
  day: number
  period: number
  subject: string
  subject_code?: string
  teacher: string
  classroom?: string
  section: string
  batch: string
  duration_hours?: number
}

interface BatchSection {
  batch_id: number
  batch_name: string
  section_name: string
  timetable: TimetableEntry[]
}

interface AllTimetablesDisplayProps {
  refreshTrigger?: number
}

const PERIOD_TIMINGS = {
  1: "08:00–09:30",
  2: "09:30–11:00",
  3: "11:00–12:30",
  4: "12:30–14:00",
  5: "14:00–15:30",
  6: "15:30–17:00",
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]

export default function AllTimetablesDisplay({ refreshTrigger }: AllTimetablesDisplayProps) {
  const [timetables, setTimetables] = useState<BatchSection[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [allBatches, setAllBatches] = useState<any[]>([])
  const [allSections, setAllSections] = useState<any[]>([])

  useEffect(() => {
    fetchAllBatchesAndSections()
    fetchAllTimetables()
  }, [refreshTrigger])

  const fetchAllBatchesAndSections = async () => {
    try {
      const batchesRes = await api.get("/batches/")
      setAllBatches(batchesRes.data || [])
      const sectionsRes = await api.get("/sections/")
      setAllSections(sectionsRes.data || [])
    } catch (err) {
      setAllBatches([])
      setAllSections([])
    }
  }

  const fetchAllTimetables = async () => {
    setLoading(true)
    setError("")
    try {
      const allTimetablesResponse = await api.get("/timetable/all/")
      const allTimetablesData = allTimetablesResponse.data || []
      // Group timetables by batch and section
      const groupedData: { [key: string]: BatchSection } = {}
      allTimetablesData.forEach((entry: any) => {
        const key = `${entry.batch_id || entry.batch}-${entry.section}`
        if (!groupedData[key]) {
          groupedData[key] = {
            batch_id: entry.batch_id || 0,
            batch_name: entry.batch || "Unknown Batch",
            section_name: entry.section || "Unknown Section",
            timetable: [],
          }
        }
        groupedData[key].timetable.push({
          day: entry.day,
          period: entry.period,
          subject: entry.subject,
          subject_code: entry.subject_code,
          teacher: entry.teacher,
          classroom: entry.classroom,
          section: entry.section,
          batch: entry.batch,
          duration_hours: entry.duration_hours,
        })
      })
      // Now ensure every batch/section is present, even if no timetable
      const allBatchSections: BatchSection[] = []
      allBatches.forEach((batch) => {
        const batchSections = allSections.filter((s) => s.batch.id === batch.id)
        batchSections.forEach((section) => {
          const key = `${batch.id}-${section.name}`
          if (groupedData[key]) {
            allBatchSections.push(groupedData[key])
          } else {
            allBatchSections.push({
              batch_id: batch.id,
              batch_name: batch.name,
              section_name: section.name,
              timetable: [],
            })
          }
        })
      })
      setTimetables(allBatchSections)
    } catch (err) {
      setError("Failed to load timetables from database. Make sure timetables are generated first.")
      setTimetables([])
    } finally {
      setLoading(false)
    }
  }

  const renderTimetableGrid = (timetableData: TimetableEntry[]) => {
    // Group by day and period
    const periods = [1, 2, 3, 4, 5, 6]
    const table: Record<number, Record<number, TimetableEntry>> = {}

    timetableData.forEach((entry) => {
      if (!table[entry.day]) table[entry.day] = {}
      table[entry.day][entry.period] = entry
    })

    return (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b">
              <th className="text-left p-3 font-semibold bg-muted/50">Day</th>
              {periods.map((period) => (
                <th key={period} className="text-center p-3 font-semibold bg-muted/50 min-w-[140px]">
                  <div className="text-blue-600">P{period}</div>
                  <div className="text-xs text-muted-foreground font-normal">
                    {PERIOD_TIMINGS[period as keyof typeof PERIOD_TIMINGS]}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DAYS.map((day, dayIndex) => (
              <tr key={day} className="border-b hover:bg-muted/20">
                <td className="p-3 font-semibold text-primary bg-muted/30">{day}</td>
                {periods.map((period) => (
                  <td key={period} className="p-3 border-l text-center">
                    {table[dayIndex] && table[dayIndex][period] ? (
                      <div className="space-y-1">
                        <div className="font-medium text-sm">
                          {table[dayIndex][period].subject_code ? (
                            <div className="text-blue-600 font-semibold">
                              [{table[dayIndex][period].subject_code}] {table[dayIndex][period].subject}
                            </div>
                          ) : (
                            <div className="text-blue-600 font-semibold">{table[dayIndex][period].subject}</div>
                          )}
                          {/* Show duration if > 1.5 hours */}
                          {(() => {
                            console.log('Timetable cellEntry:', table[dayIndex][period]);
                            const duration = typeof table[dayIndex][period].duration_hours === 'number' ? table[dayIndex][period].duration_hours : 1.5;
                            return duration > 1.5 ? (
                              <div className="text-xs text-muted-foreground">
                                [{duration} hours]
                              </div>
                            ) : null;
                          })()}
                        </div>
                        <div className="text-sm text-gray-700">{table[dayIndex][period].teacher}</div>
                        {table[dayIndex][period].classroom && (
                          <div className="text-sm text-gray-600">{table[dayIndex][period].classroom}</div>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  // Group timetables by batch
  const groupedTimetables = timetables.reduce(
    (acc, item) => {
      const key = `${item.batch_id}-${item.batch_name}`
      if (!acc[key]) {
        acc[key] = {
          batch_id: item.batch_id,
          batch_name: item.batch_name,
          sections: [],
        }
      }
      acc[key].sections.push(item)
      return acc
    },
    {} as Record<string, { batch_id: number; batch_name: string; sections: BatchSection[] }>,
  )

  // Debug: log the grouped timetables before rendering
  console.log("Grouped timetables:", groupedTimetables)

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <div className="flex items-center gap-2">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
            <span>Loading timetables from database...</span>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (error) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <p className="text-muted-foreground italic">{error}</p>
        </CardContent>
      </Card>
    )
  }

  if (Object.keys(groupedTimetables).length === 0) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <p className="text-muted-foreground italic">
            No timetables generated yet. Click "Generate Timetable" to create them.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-8">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-2xl">
            <Calendar className="h-6 w-6" />
            All Generated Timetables ({timetables.length} sections)
          </CardTitle>
        </CardHeader>
      </Card>

      {Object.values(groupedTimetables).map((batch) => (
        <div key={`${batch.batch_id}-${batch.batch_name}`} className="space-y-6">
          <div className="text-xl font-bold text-gray-800">{batch.batch_name}</div>

          {batch.sections.map((section) => (
            <div key={`${batch.batch_id}-${section.section_name}`} className="space-y-4">
              <div className="text-lg font-semibold text-gray-700">Section {section.section_name}</div>

              <Card className="w-full">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Clock className="h-5 w-5" />
                    Section Timetable ({section.timetable.length} periods)
                  </CardTitle>
                </CardHeader>
                <CardContent>{renderTimetableGrid(section.timetable)}</CardContent>
              </Card>

              {/* Find the section object to get its numeric id */}
              {(() => {
                const sectionObj = allSections.find(
                  (s) => s.batch.id === batch.batch_id && s.name === section.section_name
                );
                return (
                  <ExportButtons type="section" id={sectionObj ? sectionObj.id : undefined} />
                );
              })()}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

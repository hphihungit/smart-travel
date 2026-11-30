import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

/** Trung tâm Đà Nẵng (docs/PARAMS.md) khi chưa có toạ độ. */
const DA_NANG: [number, number] = [16.0544, 108.2022]

const pin = L.divIcon({
  className: '',
  html: '<span style="display:block;width:22px;height:22px;border-radius:9999px;border:3px solid #fff;background:#fa8927;'
    + 'box-shadow:0 4px 10px rgb(11 34 62 / .3)"></span>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
})

/**
 * Bản đồ chọn toạ độ cho form admin (PRD US7.1): bấm lên bản đồ → `onPick(lat, lng)` (làm tròn 6 chữ số). Toạ độ nhập
 * tay hợp lệ thì ghim di chuyển theo. Tải lười cùng Leaflet.
 */
export default function CoordPicker({ lat, lng, label, onPick }: {
  lat: number | null
  lng: number | null
  label: string
  onPick: (lat: number, lng: number) => void
}) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const marker = useRef<L.Marker | null>(null)
  const pick = useRef(onPick)
  useEffect(() => {
    pick.current = onPick
  })

  useEffect(() => {
    if (!el.current) return
    const m = L.map(el.current, { scrollWheelZoom: false }).setView(DA_NANG, 12)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m)
    m.on('click', (e: L.LeafletMouseEvent) => {
      const round = (v: number) => Math.round(v * 1e6) / 1e6
      pick.current(round(e.latlng.lat), round(e.latlng.lng))
    })
    map.current = m
    return () => {
      m.remove()
      map.current = null
      marker.current = null
    }
  }, [])

  useEffect(() => {
    const m = map.current
    if (!m) return
    if (lat === null || lng === null) {
      marker.current?.remove()
      marker.current = null
      return
    }
    if (marker.current) marker.current.setLatLng([lat, lng])
    else marker.current = L.marker([lat, lng], { icon: pin, keyboard: false }).addTo(m)
    if (!m.getBounds().contains([lat, lng])) m.setView([lat, lng], Math.max(m.getZoom(), 14))
  }, [lat, lng])

  return <div ref={el} role="region" aria-label={label} className="size-full" />
}

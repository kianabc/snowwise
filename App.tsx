import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { fetchHourlyAll, PAST_DAYS } from './src/forecast';
import { Resort, RESORTS } from './src/resorts';
import { DayScore, scoreForecast, VERDICT_COLORS } from './src/score';

type ResortForecast = { resort: Resort; days: DayScore[]; error?: string };

const FAVORITES_KEY = 'favorites:v1';

function dayLabel(date: string, index: number) {
  if (index === 0) return 'Today';
  const d = new Date(`${date}T12:00:00`);
  return d.toLocaleDateString(undefined, { weekday: 'short' });
}

async function loadAll(): Promise<ResortForecast[]> {
  try {
    const all = await fetchHourlyAll(RESORTS);
    return RESORTS.map((resort, i) => {
      const hourly = all[i];
      return { resort, days: scoreForecast(hourly, hourly.time[PAST_DAYS * 24].slice(0, 10)) };
    });
  } catch (e) {
    const error = e instanceof Error ? e.message : 'Failed to load';
    return RESORTS.map((resort) => ({ resort, days: [], error }));
  }
}

type Coords = { lat: number; lon: number };

/** Great-circle distance in miles. */
function milesBetween(a: Coords, b: Coords) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}

/** The three things that matter: new snow, snow quality, verdict. */
function DaySummary({ day, title, note }: { day: DayScore; title: string; note?: string }) {
  return (
    <View style={styles.row}>
      <View style={styles.snowBox}>
        <Text style={styles.snowNumber}>{day.newSnow >= 10 ? Math.round(day.newSnow) : day.newSnow}"</Text>
        <Text style={styles.snowCaption}>new snow</Text>
      </View>
      <View style={styles.flex}>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardTitle, styles.flex]}>{title}</Text>
          {note && <Text style={styles.muted}>{note}</Text>}
        </View>
        <View style={styles.verdictRow}>
          <View style={[styles.pill, { backgroundColor: VERDICT_COLORS[day.verdict] }]}>
            <Text style={styles.pillText}>{day.verdict}</Text>
          </View>
          <Text style={styles.quality}>{day.snowQuality}</Text>
        </View>
        <Text style={styles.summary}>{day.summary}</Text>
      </View>
    </View>
  );
}

export default function App() {
  const [data, setData] = useState<ResortForecast[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dayIndex, setDayIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [here, setHere] = useState<Coords | null>(null);
  const [sortBy, setSortBy] = useState<'nearest' | 'best'>('nearest');

  useEffect(() => {
    (async () => {
      try {
        const { granted } = await Location.requestForegroundPermissionsAsync();
        if (!granted) return;
        const pos =
          (await Location.getLastKnownPositionAsync()) ??
          (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
        setHere({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      } catch {
        // No location: the list falls back to best-first.
      }
    })();
  }, []);

  const miles = useCallback((r: Resort) => (here ? milesBetween(here, r) : null), [here]);
  const byNearest = sortBy === 'nearest' && here !== null;
  const [openDetails, setOpenDetails] = useState<string | null>(null);

  const load = useCallback(async () => {
    setData(await loadAll());
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(FAVORITES_KEY)
      .then((v) => v && setFavorites(JSON.parse(v)))
      .catch(() => {});
    load().finally(() => setLoading(false));
  }, [load]);

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id];
      AsyncStorage.setItem(FAVORITES_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const dates = useMemo(() => data.find((d) => d.days.length)?.days.map((d) => d.date) ?? [], [data]);

  const ranked = useMemo(
    () =>
      data
        .filter((d) => !favoritesOnly || favorites.includes(d.resort.id))
        .slice()
        .sort((a, b) =>
          byNearest
            ? miles(a.resort)! - miles(b.resort)!
            : (b.days[dayIndex]?.score ?? -1) - (a.days[dayIndex]?.score ?? -1),
        ),
    [data, dayIndex, favorites, favoritesOnly, byNearest, miles],
  );

  const selected = data.find((d) => d.resort.id === selectedId);

  if (loading) {
    return (
      <View style={[styles.screen, styles.center]}>
        <ActivityIndicator size="large" />
        <Text style={styles.muted}>Loading forecasts…</Text>
      </View>
    );
  }

  if (selected) {
    return (
      <View style={styles.screen}>
        <StatusBar style="dark" />
        <View style={styles.header}>
          <Pressable onPress={() => setSelectedId(null)} hitSlop={12}>
            <Text style={styles.link}>‹ All resorts</Text>
          </Pressable>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.title}>{selected.resort.name}</Text>
              <Text style={styles.muted}>
                {selected.resort.region} · mid-mountain {Math.round(selected.resort.elevationM * 3.281).toLocaleString()} ft
              </Text>
            </View>
            <Pressable onPress={() => toggleFavorite(selected.resort.id)} hitSlop={12}>
              <Text style={styles.star}>{favorites.includes(selected.resort.id) ? '★' : '☆'}</Text>
            </Pressable>
          </View>
        </View>
        <ScrollView contentContainerStyle={styles.listPad}>
          {selected.error && <Text style={styles.error}>{selected.error}</Text>}
          {selected.days.map((day, i) => (
            <View key={day.date} style={styles.card}>
              <DaySummary day={day} title={dayLabel(day.date, i)} />
              <Pressable onPress={() => setOpenDetails(openDetails === day.date ? null : day.date)} hitSlop={8}>
                <Text style={styles.detailsLink}>{openDetails === day.date ? 'Hide details' : 'Details'}</Text>
              </Pressable>
              {openDetails === day.date && (
                <View>
                  <Text style={styles.muted}>
                    Score {day.score.toFixed(1)}/10 · {day.lowF}–{day.highF}°F · gusts {day.maxGust} mph · {day.avgCloud}%
                    cloud · {day.stormTotal}" in last 3 days
                  </Text>
                  {day.factors.map((f) => (
                    <View key={f.label} style={styles.factorRow}>
                      <Text style={styles.factorLabel}>{f.label}</Text>
                      <Text style={[styles.factorDelta, { color: f.delta >= 0 ? '#0F766E' : '#B91C1C' }]}>
                        {f.delta > 0 ? '+' : ''}
                        {f.delta.toFixed(1)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          ))}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>Ski quality</Text>
          <Pressable onPress={() => setFavoritesOnly((v) => !v)} hitSlop={12}>
            <Text style={styles.link}>{favoritesOnly ? '★ Favorites' : '☆ All resorts'}</Text>
          </Pressable>
        </View>
        <View style={styles.row}>
          <Text style={styles.muted}>Sort:</Text>
          {(['nearest', 'best'] as const).map((s) => (
            <Pressable key={s} onPress={() => setSortBy(s)} hitSlop={8} disabled={s === 'nearest' && !here}>
              <Text style={[styles.sortOption, (s === 'nearest') === byNearest && styles.sortActive]}>
                {s === 'nearest' ? (here ? 'Nearest to me' : 'Nearest (location off)') : 'Best snow'}
              </Text>
            </Pressable>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
          {dates.map((date, i) => (
            <Pressable
              key={date}
              onPress={() => setDayIndex(i)}
              style={[styles.chip, i === dayIndex && styles.chipActive]}
            >
              <Text style={[styles.chipText, i === dayIndex && styles.chipTextActive]}>{dayLabel(date, i)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <FlatList
        data={ranked}
        keyExtractor={(item) => item.resort.id}
        contentContainerStyle={styles.listPad}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
        ListEmptyComponent={<Text style={styles.muted}>No favorites yet. Open a resort and tap the star.</Text>}
        renderItem={({ item }) => {
          const day = item.days[dayIndex];
          return (
            <Pressable style={styles.card} onPress={() => setSelectedId(item.resort.id)}>
              {day ? (
                <DaySummary
                  day={day}
                  title={(favorites.includes(item.resort.id) ? '★ ' : '') + item.resort.name}
                  note={here ? `${Math.round(miles(item.resort)!)} mi` : undefined}
                />
              ) : (
                <Text style={styles.cardTitle}>
                  {item.resort.name} — {item.error ?? 'no forecast'}
                </Text>
              )}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F3F4F6' },
  center: { alignItems: 'center', justifyContent: 'center', gap: 12 },
  header: {
    paddingTop: Platform.OS === 'web' ? 20 : 60,
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#D1D5DB',
    gap: 8,
  },
  snowBox: { width: 68, alignItems: 'center' },
  snowNumber: { fontSize: 26, fontWeight: '800', color: '#111827' },
  snowCaption: { fontSize: 11, color: '#6B7280' },
  verdictRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  pill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 10 },
  pillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  quality: { fontSize: 14, fontWeight: '600', color: '#374151' },
  summary: { fontSize: 14, color: '#4B5563', marginTop: 4 },
  detailsLink: { fontSize: 14, color: '#1D4ED8', fontWeight: '600', marginTop: 10 },
  sortOption: { fontSize: 14, fontWeight: '600', color: '#6B7280' },
  sortActive: { color: '#111827', textDecorationLine: 'underline' },
  title: { fontSize: 28, fontWeight: '700', color: '#111827' },
  link: { fontSize: 16, color: '#1D4ED8', fontWeight: '600' },
  star: { fontSize: 30, color: '#D97706' },
  muted: { fontSize: 13, color: '#6B7280', marginTop: 2 },
  error: { color: '#B91C1C', marginBottom: 12 },
  chips: { marginTop: 4 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: '#E5E7EB', marginRight: 8 },
  chipActive: { backgroundColor: '#111827' },
  chipText: { fontSize: 14, fontWeight: '600', color: '#374151' },
  chipTextActive: { color: '#FFFFFF' },
  listPad: { padding: 12, paddingBottom: 40 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 12, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  flex: { flex: 1 },
  cardTitle: { fontSize: 17, fontWeight: '600', color: '#111827' },
  factorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
    marginTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E5E7EB',
  },
  factorLabel: { fontSize: 14, color: '#374151', flex: 1 },
  factorDelta: { fontSize: 14, fontWeight: '700', marginLeft: 12 },
});

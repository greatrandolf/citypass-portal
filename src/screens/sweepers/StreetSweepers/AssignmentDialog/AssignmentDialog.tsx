import { useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Checkbox } from '@packages/ui/Checkbox';
import { DateField } from '@packages/ui/DateField';
import { Dialog } from '@packages/ui/Dialog';
import { SelectField } from '@packages/ui/SelectField';

import { Typography } from '@/constants/theme';
import { useCreateAssignment } from '@/hooks/use-sweepers';
import { useTheme } from '@/hooks/use-theme';
import {
  ASSIGNMENT_CONFLICT_MESSAGES,
  SweepersError,
  SWEEPERS_ERROR_MESSAGES,
  type Assignment,
  type Cleaner,
  type ConflictReason,
  type SweeperRoute,
} from '@/services';
import {
  END_MINUTES,
  sortedDays,
  START_MINUTES,
  validateAssignmentForm,
  type AssignmentFormErrors,
} from '@/utils/sweeper-forms';
import { DAY_NAMES, formatMinute } from '@/utils/sweeper-schedule';

import { styles } from './styles';

export const TIME_ZONE_NOTE = 'Times are Philippine time (Asia/Manila)';
export const NO_ACTIVE_CLEANERS = 'No active cleaners. Add one on the Cleaners page.';
const WEEKDAYS = [1, 2, 3, 4, 5] as const;
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7] as const;

export type AssignmentDialogProps = {
  route: SweeperRoute;
  /** Every cleaner; only active ones are offered. */
  cleaners: readonly Cleaner[];
  /** Manila today (`YYYY-MM-DD`): the default and earliest start date. */
  today: string;
  onClose: () => void;
  onSaved: (assignment: Assignment) => void;
};

/**
 * Assign a cleaner to a route for some weekdays, a time range (15-minute steps, Manila time) and a
 * date range. Mount it only while open: its fields start fresh each time. The server checks overlaps
 * with the route's and the cleaner's other assignments; those come back as inline errors (AC-20).
 */
export function AssignmentDialog({ route, cleaners, today, onClose, onSaved }: AssignmentDialogProps) {
  const theme = useTheme();
  const create = useCreateAssignment();
  const active = useMemo(() => cleaners.filter((c) => c.status === 'active'), [cleaners]);
  const byId = useMemo(() => new Map(active.map((c) => [c.id, c])), [active]);
  const [cleanerId, setCleanerId] = useState('');
  const [days, setDays] = useState<number[]>([]);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState('');
  const [errors, setErrors] = useState<AssignmentFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const busy = create.isPending;

  const clearError = (key: keyof AssignmentFormErrors) => {
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
    setFormError(null);
  };
  const toggleDay = (day: number, on: boolean) => {
    setDays((d) => (on ? sortedDays([...d, day]) : d.filter((x) => x !== day)));
    clearError('daysOfWeek');
  };
  const preset = (preset: readonly number[]) => {
    setDays([...preset]);
    clearError('daysOfWeek');
  };

  const submit = async () => {
    if (inFlight.current) return;
    const values = {
      cleanerId,
      daysOfWeek: days,
      startMinute: start === '' ? null : Number(start),
      endMinute: end === '' ? null : Number(end),
      startDate,
      endDate,
    };
    const found = validateAssignmentForm(values, today);
    setErrors(found);
    setFormError(null);
    if (Object.values(found).some(Boolean)) return;
    inFlight.current = true;
    try {
      const saved = await create.mutateAsync({
        cleanerId,
        routeId: route.id,
        daysOfWeek: sortedDays(days),
        startMinute: values.startMinute as number,
        endMinute: values.endMinute as number,
        startDate: startDate.trim(),
        endDate: endDate.trim() || null,
      });
      onSaved(saved);
    } catch (e) {
      if (e instanceof SweepersError) {
        const reason = e.reason as ConflictReason | undefined;
        if (reason && reason in ASSIGNMENT_CONFLICT_MESSAGES) {
          // Route conflicts belong to the time range; cleaner problems to the cleaner field.
          const message = ASSIGNMENT_CONFLICT_MESSAGES[reason];
          setErrors(reason === 'route-conflict' ? { startMinute: message } : { cleanerId: message });
        } else if (e.fieldErrors && Object.keys(e.fieldErrors).length > 0) {
          setErrors(e.fieldErrors as AssignmentFormErrors);
        } else {
          setFormError(e.message);
        }
      } else {
        setFormError(SWEEPERS_ERROR_MESSAGES.unknown);
      }
    } finally {
      inFlight.current = false;
    }
  };

  return (
    <Dialog
      visible
      title={`Assign cleaner to Route ${route.number}`}
      onRequestClose={onClose}
      testID="assignment-dialog"
      footer={
        <View style={styles.footer}>
          <Button label="Cancel" variant="text" onPress={onClose} disabled={busy} />
          <Button label="Save" icon="check" loading={busy} loadingLabel="Saving" onPress={() => void submit()} testID="assignment-save" />
        </View>
      }>
      <View style={styles.form}>
        {formError ? <Banner variant="error" message={formError} testID="assignment-error" /> : null}
        <SelectField
          label="Cleaner"
          value={cleanerId}
          options={active.map((c) => c.id)}
          optionLabel={(id) => `${id} — ${byId.get(id)?.fullName ?? ''}`}
          placeholder={active.length === 0 ? NO_ACTIVE_CLEANERS : 'Choose a cleaner'}
          disabled={active.length === 0 || busy}
          onChange={(id) => {
            setCleanerId(id);
            clearError('cleanerId');
          }}
          error={errors.cleanerId}
          testID="assignment-cleaner"
        />

        <View
          style={styles.group}
          role="group"
          aria-label="Days"
          accessibilityLabel="Days">
          <View style={styles.groupHeader}>
            <Text style={[Typography.labelLg, { color: theme.onSurface }]}>Days</Text>
            <View style={styles.presets}>
              <Button label="Mon–Fri" variant="outline" size="sm" onPress={() => preset(WEEKDAYS)} testID="preset-weekdays" />
              <Button label="Every day" variant="outline" size="sm" onPress={() => preset(EVERY_DAY)} testID="preset-every-day" />
            </View>
          </View>
          <View style={styles.days}>
            {DAY_NAMES.map((name, i) => {
              const day = i + 1;
              return (
                <View key={name} style={styles.day}>
                  <Checkbox checked={days.includes(day)} onChange={(on) => toggleDay(day, on)} label={name} disabled={busy} testID={`day-${day}`} />
                  <Text style={[Typography.bodyMd, { color: theme.onSurface }]} aria-hidden importantForAccessibility="no">
                    {name.slice(0, 3)}
                  </Text>
                </View>
              );
            })}
          </View>
          {errors.daysOfWeek ? (
            <Text role="alert" accessibilityLiveRegion="polite" style={[Typography.labelMd, { color: theme.error }]} testID="days-error">
              {errors.daysOfWeek}
            </Text>
          ) : null}
        </View>

        <View style={styles.pair}>
          <SelectField
            label="Start time"
            value={start}
            options={START_MINUTES.map(String)}
            optionLabel={(m) => formatMinute(Number(m))}
            placeholder="Choose"
            disabled={busy}
            onChange={(v) => {
              setStart(v);
              clearError('startMinute');
            }}
            error={errors.startMinute}
            style={styles.half}
            testID="assignment-start"
          />
          <SelectField
            label="End time"
            value={end}
            options={END_MINUTES.map(String)}
            optionLabel={(m) => formatMinute(Number(m))}
            placeholder="Choose"
            disabled={busy}
            onChange={(v) => {
              setEnd(v);
              clearError('endMinute');
            }}
            error={errors.endMinute}
            style={styles.half}
            testID="assignment-end"
          />
        </View>
        <Text style={[Typography.labelSm, { color: theme.onSurfaceVariant }]}>{TIME_ZONE_NOTE}</Text>

        <View style={styles.pair}>
          <DateField
            label="Start date"
            value={startDate}
            min={today}
            onChange={(v) => {
              setStartDate(v);
              clearError('startDate');
            }}
            error={errors.startDate}
            editable={!busy}
            style={styles.half}
            testID="assignment-start-date"
          />
          <DateField
            label="End date (optional)"
            value={endDate}
            min={startDate || today}
            onChange={(v) => {
              setEndDate(v);
              clearError('endDate');
            }}
            error={errors.endDate}
            helperText="Leave empty for no end date"
            clearable
            editable={!busy}
            style={styles.half}
            testID="assignment-end-date"
          />
        </View>
      </View>
    </Dialog>
  );
}

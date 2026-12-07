import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';
import { SelectField } from '@packages/ui/SelectField';
import { useBreakpoint } from '@packages/responsive';

import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { useDistrictsQuery, useRoutesQuery } from '@/hooks/use-sweepers';
import { useTheme } from '@/hooks/use-theme';
import type { District, SweeperRoute } from '@/services/sweepers';

import { pickDistrict } from '../StreetSweepers/route-views';
import { DistrictForm } from './DistrictForm';
import { RouteForm } from './RouteForm';
import { styles } from './styles';

export const AREAS_TITLE = 'Districts & Routes';
export const AREAS_SUBTITLE = 'Draw district outlines and route areas. Routes are edited, never deleted.';
export const NO_DISTRICTS_TEXT = 'No districts yet. Add the first one with New district.';
export const NO_ROUTES_TEXT = 'No routes in this district yet.';
export const EDITOR_HINT = 'Choose a route to edit, or add a new one.';
export const AREAS_LOAD_ERROR = 'The districts could not be loaded.';
export const ROUTES_LOAD_ERROR = 'The routes could not be loaded.';

type Editor = { kind: 'route'; route: SweeperRoute | null } | { kind: 'district'; district: District | null } | null;

/** Districts & Routes: pick a district, then draw or edit its outline and its routes' polygons. */
export function DistrictsRoutesScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { isFormTwoCol, isTwoColumn } = useBreakpoint();
  const districts = useDistrictsQuery();
  const [chosenId, setChosenId] = useState<string | undefined>();
  const [editor, setEditor] = useState<Editor>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const sorted = useMemo(() => [...(districts.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [districts.data]);
  const byId = useMemo(() => new Map(sorted.map((d) => [d.id, d])), [sorted]);
  const district = pickDistrict(sorted, chosenId);
  const routes = useRoutesQuery(district?.id ?? null);
  const routeList = routes.data ?? [];
  const editing = editor !== null;

  const editorPanel =
    editor?.kind === 'district' ? (
      <DistrictForm
        key={editor.district?.id ?? 'new-district'}
        district={editor.district}
        routes={editor.district ? routeList : []}
        onCancel={() => setEditor(null)}
        onSaved={(saved, created) => {
          setEditor(null);
          setChosenId(saved.id);
          setNotice(created ? `${saved.name} was added.` : `${saved.name} was saved.`);
        }}
      />
    ) : editor?.kind === 'route' && district ? (
      <RouteForm
        key={editor.route?.id ?? 'new-route'}
        district={district}
        route={editor.route}
        otherRoutes={routeList.filter((r) => r.id !== editor.route?.id)}
        onCancel={() => setEditor(null)}
        onSaved={(saved, created) => {
          setEditor(null);
          setNotice(created ? `Route ${saved.number} was added to ${district.name}.` : `Route ${saved.number} was saved.`);
        }}
      />
    ) : (
      <Card style={styles.hint}>
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{EDITOR_HINT}</Text>
      </Card>
    );

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[isFormTwoCol ? styles.content : styles.contentCompact, { paddingBottom: insets.bottom + 24 }]}>
      <DocumentTitle title={AREAS_TITLE} />
      <View style={styles.page}>
        <View style={styles.headerText}>
          <Text
            accessibilityRole="header"
            aria-level={1}
            style={[isFormTwoCol ? Typography.headlineLg : Typography.headlineMd, { color: theme.onSurface }]}>
            {AREAS_TITLE}
          </Text>
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{AREAS_SUBTITLE}</Text>
        </View>

        {notice ? <Banner variant="success" message={notice} onDismiss={() => setNotice(null)} testID="areas-notice" /> : null}

        {districts.isError ? (
          <Banner variant="error" message={AREAS_LOAD_ERROR} testID="areas-error">
            <Button label="Retry" variant="outline" size="sm" icon="refresh" onPress={() => void districts.refetch()} style={styles.retry} />
          </Banner>
        ) : districts.isPending ? (
          <View style={styles.state} accessible accessibilityRole="progressbar" accessibilityLabel="Loading districts" aria-busy>
            <ActivityIndicator color={theme.primary} />
          </View>
        ) : (
          <>
            <View style={styles.toolbar}>
              {district ? (
                <SelectField
                  label="District"
                  value={district.id}
                  options={sorted.map((d) => d.id)}
                  optionLabel={(id) => byId.get(id)?.name ?? id}
                  onChange={(id) => setChosenId(id)}
                  disabled={editing}
                  style={styles.districtSelect}
                  testID="areas-district"
                />
              ) : null}
              <View style={styles.toolbarButtons}>
                <Button
                  label="New district"
                  variant="outline"
                  icon="add"
                  disabled={editing}
                  onPress={() => setEditor({ kind: 'district', district: null })}
                  testID="new-district"
                />
                {district ? (
                  <Button
                    label="Edit district"
                    variant="outline"
                    icon="edit"
                    disabled={editing}
                    accessibilityLabel={`Edit district ${district.name}`}
                    onPress={() => setEditor({ kind: 'district', district })}
                    testID="edit-district"
                  />
                ) : null}
              </View>
            </View>

            {!district && !editing ? (
              <Text style={[Typography.bodyMd, styles.empty, { color: theme.onSurfaceVariant }]} testID="areas-no-districts">
                {NO_DISTRICTS_TEXT}
              </Text>
            ) : (
              <View style={isTwoColumn ? styles.grid : styles.stack}>
                {district ? (
                  <View style={isTwoColumn ? styles.left : undefined}>
                    <Card style={styles.listCard} testID="areas-routes">
                      <View style={styles.listHeader}>
                        <Text accessibilityRole="header" aria-level={2} style={[Typography.titleLgDisplay, styles.listTitle, { color: theme.onSurface }]}>
                          {`${district.name} Routes`}
                        </Text>
                        <Button
                          label="New route"
                          icon="add"
                          size="sm"
                          disabled={editing || !routes.data}
                          onPress={() => setEditor({ kind: 'route', route: null })}
                          testID="new-route"
                        />
                      </View>
                      {routes.isError ? (
                        <Banner variant="error" message={ROUTES_LOAD_ERROR}>
                          <Button label="Retry" variant="outline" size="sm" icon="refresh" onPress={() => void routes.refetch()} style={styles.retry} />
                        </Banner>
                      ) : routes.isPending ? (
                        <View style={styles.state} accessible accessibilityRole="progressbar" accessibilityLabel="Loading routes" aria-busy>
                          <ActivityIndicator color={theme.primary} />
                        </View>
                      ) : routeList.length === 0 ? (
                        <Text style={[Typography.bodyMd, styles.empty, { color: theme.onSurfaceVariant }]}>{NO_ROUTES_TEXT}</Text>
                      ) : (
                        <View style={styles.list}>
                          {routeList.map((r) => (
                            <View
                              key={r.id}
                              style={[
                                styles.row,
                                { borderColor: theme.outlineVariant },
                                editor?.kind === 'route' && editor.route?.id === r.id && { backgroundColor: theme.surfaceContainerHigh },
                              ]}
                              testID={`areas-route-${r.number}`}>
                              <Text style={[Typography.monoSm, styles.number, { color: theme.onSurfaceVariant }]}>{r.number}</Text>
                              <View style={styles.rowText}>
                                <Text style={[Typography.labelLg, { color: theme.onSurface }]}>{r.label}</Text>
                                {r.street ? <Text style={[Typography.labelSm, { color: theme.onSurfaceVariant }]}>{r.street}</Text> : null}
                              </View>
                              <Button
                                label="Edit"
                                variant="outline"
                                size="sm"
                                icon="edit"
                                disabled={editing}
                                accessibilityLabel={`Edit Route ${r.number}`}
                                onPress={() => setEditor({ kind: 'route', route: r })}
                                testID={`edit-route-${r.number}`}
                              />
                            </View>
                          ))}
                        </View>
                      )}
                    </Card>
                  </View>
                ) : null}
                <View style={isTwoColumn ? styles.right : undefined}>{editorPanel}</View>
              </View>
            )}
          </>
        )}
      </View>
    </ScrollView>
  );
}

/**
 * The single lazy chunk for every Leaflet view (web only). Both loaders (`load-leaflet-map.ts` and
 * the Districts & Routes `load-polygon-editor.ts`) import THIS module, so Metro emits one async chunk
 * holding Leaflet and both views. Two separate dynamic imports would make Leaflet a shared module,
 * which Metro moves into the eagerly loaded `__common` chunk (AC-17, AC-39).
 */
export { LeafletRouteMap } from './LeafletRouteMap.web';
export { LeafletPolygonEditor } from '../../DistrictsRoutes/PolygonEditor/LeafletPolygonEditor.web';
// Vendor business location picker (business-location-map); same chunk so Leaflet stays in one place.
export { LeafletLocationMap } from '../../../vendors/VendorRegistration/LocationPicker/LeafletLocationMap.web';

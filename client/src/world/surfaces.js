// Locally bundled CC0 material scans. Decode alongside the city and keep the
// source pixels, so visiting another floor never starts a network request.
import stone from '../../assets/marble_01.webp';
import parquet from '../../assets/herringbone_parquet.webp';
import oak from '../../assets/oak_veneer_03.webp';
import street from '../../assets/clean_asphalt.webp';

export const surfaces = {};
export const surfacesReady = Promise.all(Object.entries({ stone, parquet, oak, street }).map(([key, url]) => {
  const im = new Image();
  im.src = url;
  return im.decode().then(() => { surfaces[key] = im; }).catch(() => {});
}));

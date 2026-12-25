// How big people, animals and vehicles are drawn. The approved painted look has them larger than life (people 1.5 x, vehicles
// 1.6 x) among houses of their real size, to be seen from high up. From a scooter's saddle that shows: a passer-by was as
// tall as a shop's awning, a parked scooter small beside a car. So with the ride everything is its real size (25 Dec 2026).
import { RIDE } from '../entities/rideFlag'; import { AAA } from './aaa';

/** Vehicles, and the lengths and widths that go with them. */
export const CARS = RIDE ? 1 : 1.6;
/** What was measured for vehicles drawn at 1.6 (axles, how far they keep apart), at the size they are drawn now. */
export const CAR_K = CARS / 1.6;
/** The figures of the town: made about 2 m tall (the realistic ones 1.73 m) and drawn at 1.22; an adult of 1.68 m with the ride. */
export const FOLK_K = !RIDE ? 1 : AAA ? 0.795 : 0.69;
/** The same for the figures that stay the toy ones, 2 m tall: the townspeople with a name. */
export const FOLK2 = RIDE ? 0.69 : 1;
/** The player. */
export const PLAYER = RIDE ? 1 : 1.5;
/** The scooters at the kerb (the one you ride is always its real size: it is only there with the ride). */
export const KERB_BIKE = RIDE ? 1 : 1.1;
/** Cows (made with a back 1.8 m high) and dogs and cats. */
export const COW = RIDE ? 0.68 : 1.25, PET = RIDE ? 0.7 : 1;
/** Walking: a small person's own pace (they were quick, for their long legs). */
export const PACE_K = RIDE ? 0.55 : 1;

# API reference

All addresses start with the backend address, for example `http://localhost:5000`.

- **Public** routes need no sign-in. Some check scanner keys or limits themselves.
- **Signed in** routes need the header `Authorization: Bearer <token>`. You get the token from `POST /api/auth/login`. Station admins and super admins also confirm a code with `POST /api/auth/2fa/verify`.
- Routes that list roles return `403` for everyone else.
- Errors look like `{ "error": "message" }`.

## Sign-in and accounts

Code: `backend/src/controllers/auth.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | Public | `login` |
| POST | `/api/auth/2fa/verify` | Public | `verifyTwoFactor` |
| POST | `/api/auth/register` | Public | `register` |
| POST | `/api/auth/reset-password` | Public | `resetPassword` |
| GET | `/api/auth/social/providers` | Public | `listSocialProviders` |
| GET | `/api/auth/social/url` | Public | `getSocialSignInUrl` |
| GET | `/auth/callback/google` | Public | `googleCallback` |
| POST | `/auth/callback/apple` | Public | `appleCallbackPost` |
| GET | `/auth/callback/apple` | Public | `appleCallbackGet` |
| POST | `/api/auth/social/exchange` | Public | `exchangeSocialCode` |
| POST | `/api/auth/logout` | Public | `logout` |
| DELETE | `/api/auth/account` | Signed in | `deleteAccount` |
| GET | `/api/auth/me` | Signed in | `getCurrentUser` |
| PATCH | `/api/auth/preferences` | Signed in | `updatePreferences` |

## Public station data

Code: `backend/src/controllers/station.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| GET | `/api/public/station` | Public | `getPublicStation` |
| GET | `/api/public/stream` | Public | `streamStationUpdates` |

## AI assistant and translation

Code: `backend/src/controllers/assistant.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| POST | `/api/assistant/chat` | Public | `chatWithAssistant` |
| POST | `/api/translate` | Public | `translateTexts` |

## News

Code: `backend/src/controllers/news.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| GET | `/api/news` | Public | `listPublicNews` |
| GET | `/api/news/media/:id` | Public | `getNewsMedia` |
| GET | `/api/news/:idOrSlug` | Public | `getNewsPost` |
| GET | `/api/admin/news` | station_admin, super_admin | `listAdminNews` |
| POST | `/api/admin/news/upload` | station_admin, super_admin | `uploadNewsMedia` |
| POST | `/api/admin/news` | station_admin, super_admin | `createNewsPost` |
| PATCH | `/api/admin/news/:id` | station_admin, super_admin | `updateNewsPost` |
| DELETE | `/api/admin/news/:id` | station_admin, super_admin | `deleteNewsPost` |

## Tickets

Code: `backend/src/controllers/tickets.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| GET | `/api/tickets/mine` | Signed in | `listMyTickets` |
| POST | `/api/tickets` | Signed in | `createTicket` |
| POST | `/api/tickets/:id/cancel` | Signed in | `cancelTicket` |
| POST | `/api/tickets/verify` | driver, station_admin, super_admin | `verifyTicket` |

## Seat booking

Code: `backend/src/controllers/booking.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| GET | `/api/booking/availability` | Public | `getSeatAvailability` |
| POST | `/api/booking/holds` | Public | `createSeatHold` |
| GET | `/api/booking/holds/:id` | Public | `getSeatHold` |
| POST | `/api/booking/holds/:id/release` | Public | `releaseSeatHold` |
| POST | `/api/booking/payments/initiate` | Public | `initiatePayment` |
| POST | `/api/booking/payments/confirm` | Public | `confirmPayment` |
| GET | `/api/booking/status/:holdId` | Public | `getBookingStatus` |

## Payments, receipts and refunds

Code: `backend/src/controllers/payments.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| POST | `/api/webhooks/payments/:provider` | Public | `handlePaymentWebhook` |
| POST | `/api/booking/manual-receipt` | Public | `submitManualReceipt` |
| GET | `/api/admin/receipts/:paymentId` | station_employee, station_admin, super_admin | `viewReceipt` |
| GET | `/api/admin/payments/to-review` | station_employee, station_admin, super_admin | `listPaymentsToReview` |
| POST | `/api/admin/payments/:paymentId/approve` | station_employee, station_admin, super_admin | `approvePayment` |
| POST | `/api/admin/payments/:paymentId/reject` | station_employee, station_admin, super_admin | `rejectPayment` |
| GET | `/api/admin/payment-settings` | station_admin, super_admin | `getPaymentSettings` |
| PUT | `/api/admin/payment-settings` | station_admin, super_admin | `updatePaymentSettings` |
| GET | `/api/admin/booking-finance` | station_admin, super_admin, station_employee | `getBookingFinance` |
| PATCH | `/api/admin/refunds/:id` | station_admin, super_admin, station_employee | `updateRefund` |

## Boarding queues

Code: `backend/src/controllers/queues.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| GET | `/api/queues` | Signed in | `listQueues` |
| POST | `/api/queues/join` | Public | `joinQueue` |
| POST | `/api/queues/call-next` | driver, station_admin, super_admin | `callNextInQueue` |
| POST | `/api/queues/:id/status` | driver, station_admin, super_admin | `updateQueueStatus` |

## Driver portal

Code: `backend/src/controllers/drivers.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| GET | `/api/driver/workspace` | driver, station_admin, super_admin | `getDriverWorkspace` |
| POST | `/api/driver/trips/:id/status` | driver, station_admin, super_admin | `updateTripStatus` |
| POST | `/api/driver/trips/:id/gps` | driver, station_admin, super_admin | `updateTripGps` |
| POST | `/api/trips/:id/occupancy` | driver, station_admin, super_admin | `updateTripOccupancy` |

## Emergency SOS

Code: `backend/src/controllers/sos.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| POST | `/api/sos` | driver, station_admin, super_admin | `createDriverSos` |
| POST | `/api/sos/passenger` | Public | `createPassengerSos` |
| GET | `/api/sos` | city_police, station_admin, super_admin | `listSosAlerts` |
| POST | `/api/sos/:id/action` | city_police, station_admin, super_admin, driver | `handleSosAction` |

## Reports and police

Code: `backend/src/controllers/reports.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| GET | `/api/reports` | Signed in | `listReports` |
| POST | `/api/reports` | Public | `createReport` |
| PATCH | `/api/reports/:id` | city_police, traffic_police, station_admin, super_admin | `updateReport` |
| GET | `/api/police/lookup` | city_police, traffic_police, station_admin, super_admin | `lookupVehicleOrDriver` |
| GET | `/api/police/fleet-monitor` | city_police, traffic_police, super_admin | `getFleetMonitor` |

## Gate scanning

Code: `backend/src/controllers/gate.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| GET | `/api/gate-access/dashboard` | station_admin, super_admin, station_employee, company_admin, city_police, traffic_police | `getGateDashboard` |
| GET | `/api/gate-access/logs` | station_admin, super_admin, station_employee, company_admin, city_police, traffic_police, driver | `listGateLogs` |
| POST | `/api/gate-access/recognize-plate` | station_admin, super_admin, station_employee | `recognizePlate` |
| POST | `/api/gate/scans` | Public | `submitGateScan` |
| POST | `/api/gate/scans/sync` | Public | `syncOfflineGateScans` |
| POST | `/api/gate-access/scan` | station_admin, super_admin, driver | `submitLegacyGateScan` |

## Scanners and barriers

Code: `backend/src/controllers/scanners.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| GET | `/api/admin/scanners` | station_admin, super_admin, city_police, traffic_police | `listScanners` |
| POST | `/api/admin/scanners` | station_admin, super_admin | `createScanner` |
| PATCH | `/api/admin/scanners/:id` | station_admin, super_admin | `updateScanner` |
| POST | `/api/admin/scanners/:id/rotate-key` | station_admin, super_admin | `rotateScannerKey` |
| POST | `/api/gate/devices/heartbeat` | Public | `receiveDeviceHeartbeat` |
| POST | `/api/gate/barriers/:deviceId/manual-override` | station_admin, super_admin, station_employee | `overrideBarrier` |
| POST | `/api/gate/barriers/:deviceId/ack-fault` | station_admin, super_admin, station_employee | `acknowledgeBarrierFault` |
| POST | `/api/gate/barriers/:deviceId/report-fault` | station_admin, super_admin, station_employee | `reportBarrierFault` |
| POST | `/api/gate/commands/:commandId/ack` | Public | `acknowledgeBarrierCommand` |

## Control center

Code: `backend/src/controllers/controlCenter.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| GET | `/api/control-center/summary` | station_admin, city_police, traffic_police, super_admin | `getControlCenterSummary` |

## Lost and found

Code: `backend/src/controllers/lostFound.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| POST | `/api/lost-found` | Public | `createLostFoundItem` |
| PATCH | `/api/lost-found/:id` | station_admin, super_admin | `updateLostFoundItem` |
| POST | `/api/lost-found/:id/match` | station_admin, super_admin | `matchLostFoundItem` |

## Vehicles, drivers and companies

Code: `backend/src/controllers/fleet.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| GET | `/api/admin/overview` | station_admin, company_admin, super_admin, traffic_police, city_police | `getAdminOverview` |
| POST | `/api/admin/vehicles` | station_admin, company_admin, super_admin | `createVehicle` |
| PATCH | `/api/admin/vehicles/:id` | station_admin, company_admin, super_admin | `updateVehicle` |
| POST | `/api/admin/vehicles/:id/revoke-qr` | station_admin, super_admin | `revokeVehicleQr` |
| PATCH | `/api/admin/vehicles/:id/verify` | station_admin, super_admin | `verifyVehicle` |
| POST | `/api/admin/drivers` | station_admin, company_admin, super_admin | `createDriver` |
| PATCH | `/api/admin/drivers/:id/verify` | station_admin, super_admin | `verifyDriver` |
| POST | `/api/admin/companies` | station_admin, super_admin | `createCompany` |
| PATCH | `/api/admin/companies/:id/verify` | station_admin, super_admin | `verifyCompany` |

## Routes, schedules, gates and tariffs

Code: `backend/src/controllers/routesTariffs.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| GET | `/api/destinations` | Public | `listDestinations` |
| GET | `/api/admin/destinations-tariffs/overview` | station_admin, super_admin, company_admin, traffic_police, city_police | `getTariffOverview` |
| POST | `/api/admin/destinations/calculate-distance` | station_admin, super_admin | `calculateDistance` |
| POST | `/api/admin/routes` | station_admin, super_admin | `createRoute` |
| PATCH | `/api/admin/routes/:id` | station_admin, super_admin | `updateRoute` |
| POST | `/api/admin/schedules` | station_admin, super_admin | `createSchedule` |
| PATCH | `/api/admin/gates/:id` | station_admin, super_admin | `updateGate` |
| POST | `/api/admin/tariffs` | station_admin, super_admin | `createTariff` |

## Station settings and users

Code: `backend/src/controllers/settings.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| POST | `/api/admin/facilities` | station_admin, super_admin | `createFacility` |
| PATCH | `/api/admin/facilities/:id/toggle` | station_admin, super_admin | `toggleFacility` |
| POST | `/api/admin/announcements` | station_admin, super_admin | `createAnnouncement` |
| PATCH | `/api/admin/settings` | station_admin, super_admin | `updateSettings` |
| POST | `/api/admin/users` | super_admin, station_admin | `createUser` |
| PATCH | `/api/admin/users/:id/status` | super_admin, station_admin | `updateUserStatus` |
| POST | `/api/admin/users/:id/reset-2fa` | super_admin | `resetUserTwoFactor` |

## Cities

Code: `backend/src/controllers/cities.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| GET | `/api/public/cities` | Public | `listPublicCities` |
| GET | `/api/public/cities/:slug` | Public | `getPublicCity` |
| GET | `/api/public/city-media/:filename` | Public | `getCityMedia` |
| POST | `/api/admin/cities/upload-mayor-photo` | station_admin, super_admin | `uploadMayorPhoto` |
| GET | `/api/admin/cities` | station_admin, super_admin | `listAdminCities` |
| POST | `/api/admin/cities` | station_admin, super_admin | `createCity` |
| PUT | `/api/admin/cities/:id` | station_admin, super_admin | `updateCity` |
| POST | `/api/admin/cities/:id/change-mayor` | station_admin, super_admin | `changeMayor` |
| DELETE | `/api/admin/cities/:id` | station_admin, super_admin | `deleteCity` |
| POST | `/api/admin/cities/:id/routes` | station_admin, super_admin | `createCityRoute` |
| PUT | `/api/admin/city-routes/:routeId` | station_admin, super_admin | `updateCityRoute` |
| DELETE | `/api/admin/city-routes/:routeId` | station_admin, super_admin | `deleteCityRoute` |

## Notifications

Code: `backend/src/controllers/notifications.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| GET | `/api/notifications` | Signed in | `listNotifications` |
| POST | `/api/notifications/read-all` | Signed in | `markAllNotificationsRead` |

## Parcels

Code: `backend/src/controllers/parcels.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| GET | `/api/parcels/pricing` | Public | `listParcelPricing` |
| POST | `/api/parcels/estimate` | Public | `estimateParcelPrice` |
| GET | `/api/parcels/track/:code` | Public | `trackParcel` |
| GET | `/api/parcels/mine` | Signed in | `listMyParcels` |
| POST | `/api/parcels` | Signed in | `createParcel` |
| POST | `/api/parcels/:id/pay` | Signed in | `payForParcel` |
| POST | `/api/parcels/:id/complaints` | Signed in | `createParcelComplaint` |
| GET | `/api/parcels/operations` | company_admin, driver, station_employee, station_admin, super_admin | `getParcelOperations` |
| POST | `/api/parcels/:id/accept-reject` | company_admin, driver, station_admin, super_admin | `acceptOrRejectParcel` |
| POST | `/api/parcels/:id/assign` | company_admin, station_admin, super_admin | `assignParcel` |
| POST | `/api/parcels/scan` | driver, company_admin, station_employee, station_admin, super_admin | `scanParcel` |
| POST | `/api/parcels/:id/incident` | driver, company_admin, station_employee, station_admin, super_admin | `reportParcelIncident` |
| POST | `/api/parcels/:id/recipient-otp` | station_employee, station_admin, super_admin | `sendRecipientOtp` |
| POST | `/api/parcels/:id/release` | station_employee, station_admin, super_admin | `releaseParcel` |
| POST | `/api/parcels/pricing` | station_admin, super_admin | `createParcelPricing` |
| PATCH | `/api/parcels/pricing/:id` | station_admin, super_admin | `updateParcelPricing` |
| PATCH | `/api/parcels/complaints/:id` | station_admin, super_admin, company_admin | `updateParcelComplaint` |

## Exit fees and driver wallets

Code: `backend/src/controllers/exitFees.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| GET | `/api/exit-fees/rules` | Public | `listExitFeeRules` |
| GET | `/api/driver/wallet` | driver, super_admin, station_admin, station_employee | `getDriverWallet` |
| POST | `/api/driver/wallet/top-up` | driver, super_admin, station_admin | `topUpDriverWallet` |
| POST | `/api/gate/exit-tickets/:ticketId/reprint` | driver, super_admin, station_admin, station_employee | `reprintExitTicket` |
| POST | `/api/police/exit-tickets/verify` | traffic_police, city_police, super_admin, station_admin | `verifyExitTicket` |
| GET | `/api/admin/exit-fees/overview` | super_admin, station_admin, station_employee | `getExitFeeOverview` |
| POST | `/api/admin/exit-fees/rules` | super_admin, station_admin | `saveExitFeeRule` |
| POST | `/api/admin/exit-fees/wallets/office-top-up` | super_admin, station_admin, station_employee | `officeTopUpWallet` |
| POST | `/api/admin/exit-tickets/:ticketId/refund` | super_admin, station_admin, station_employee | `refundExitFeeTicket` |
| GET | `/api/admin/exit-fees/report.csv` | super_admin, station_admin, station_employee | `downloadExitFeeReport` |

## System

Code: `backend/src/controllers/system.controller.ts`

| Method | Path | Who | Function |
| --- | --- | --- | --- |
| GET | `/api/export/:target` | Public | `exportProject` |
| GET | `/api/health` | Public | `getHealth` |
| GET | `/` | Public | `getRoot` |

import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Truck,
  CircleDashed,
  ChartPie,
  CalendarCheck,
  LayoutDashboard,
  List,
  PlusCircle,
  ClipboardList,
  MapPin,
  BarChart3,
  Users,
  UserPlus,
  Wrench,
  ShieldCheck,
  Activity,
  FileText,
  AlertCircle,
  Search,
  Globe,
} from 'lucide-react';
import { useApp } from '../AppContext';
import ExpandableSearch from '../components/common/ExpandableSearch';

const Transport: React.FC = () => {
  const { t } = useTranslation();
  const { settings } = useApp();
  const currency = settings.currency || 'SAR';
  const [activeSection, setActiveSection] = useState('dashboard');
  const [searchTerm, setSearchTerm] = useState('');

  const fleetSummary = useMemo(
    () => [
      { label: t('transport_total_vehicles'), value: 24, icon: <Truck size={20} className="text-sky-600" /> },
      { label: t('transport_vehicles_operating'), value: 12, icon: <CircleDashed size={20} className="text-emerald-600" /> },
      { label: t('transport_vehicles_on_mission'), value: 6, icon: <ChartPie size={20} className="text-orange-600" /> },
      { label: t('transport_vehicles_under_maintenance'), value: 4, icon: <CalendarCheck size={20} className="text-red-600" /> },
      { label: t('transport_vehicles_stopped'), value: 2, icon: <Truck size={20} className="text-slate-600" /> },
    ], [t]
  );

  const fleetStatus = useMemo(
    () => [
      { label: t('transport_status_in_factory'), value: 8, bgClass: 'bg-sky-100', textClass: 'text-sky-700' },
      { label: t('transport_status_on_mission'), value: 6, bgClass: 'bg-orange-100', textClass: 'text-orange-700' },
      { label: t('transport_status_under_maintenance'), value: 4, bgClass: 'bg-red-100', textClass: 'text-red-700' },
      { label: t('transport_status_out_of_service'), value: 2, bgClass: 'bg-slate-100', textClass: 'text-slate-700' },
    ], [t]
  );

  const todayTasks = useMemo(
    () => [
      { label: t('transport_tasks_orders'), value: 18 },
      { label: t('transport_tasks_deliveries'), value: 9 },
      { label: t('transport_tasks_installations'), value: 5 },
      { label: t('transport_tasks_cranes'), value: 3 },
      { label: t('transport_tasks_late'), value: 2 },
    ], [t]
  );

  const alerts = useMemo(
    () => [
      t('transport_alert_maintenance_after_300'),
      t('transport_alert_oil_change'),
      t('transport_alert_inspection_expiry'),
      t('transport_alert_insurance_expiry'),
      t('transport_alert_periodic_check_expiry'),
      t('transport_alert_driver_license_expired'),
      t('transport_alert_vehicle_not_on_time'),
      t('transport_alert_mission_hours_exceeded'),
      t('transport_alert_open_accident'),
    ], [t]
  );

  const vehicles = useMemo(
    () => [
      {
        plate: 'ب 1234 ص',
        internalId: 'TR-001',
        brand: 'هيونداي',
        model: 'هايلكس',
        year: 2021,
        color: 'أبيض',
        chassis: 'JH4KA8260MC000000',
        engine: 'D4CB123456',
        category: 'هايلكس',
        status: t('transport_status_in_factory'),
        km: 43200,
        trips: 98,
        maintenanceCount: 4,
        maintenanceCost: 12000,
        lastMaintenance: '2026-06-18',
        nextMaintenance: '2026-09-18',
        lastDriver: 'أحمد علي',
      },
      {
        plate: 'د 5678 ع',
        internalId: 'TR-002',
        brand: 'تويوتا',
        model: 'دينا',
        year: 2020,
        color: 'أزرق',
        chassis: 'JH4KA8260MC000111',
        engine: 'D4CB223344',
        category: 'دينا',
        status: t('transport_status_on_mission'),
        km: 58250,
        trips: 132,
        maintenanceCount: 6,
        maintenanceCost: 18500,
        lastMaintenance: '2026-07-03',
        nextMaintenance: '2026-10-03',
        lastDriver: 'سعيد محمد',
      },
    ], [t]
  );

  const sections = [
    { id: 'dashboard', label: t('transport_tab_dashboard'), icon: <LayoutDashboard size={18} /> },
    { id: 'vehicles', label: t('transport_tab_vehicles'), icon: <List size={18} /> },
    { id: 'add_vehicle', label: t('transport_tab_add_vehicle'), icon: <PlusCircle size={18} /> },
    { id: 'checkout', label: t('transport_tab_checkout'), icon: <ClipboardList size={18} /> },
    { id: 'trips', label: t('transport_tab_trips'), icon: <MapPin size={18} /> },
    { id: 'drivers', label: t('transport_tab_drivers'), icon: <Users size={18} /> },
    { id: 'crew', label: t('transport_tab_crew'), icon: <UserPlus size={18} /> },
    { id: 'maintenance', label: t('transport_tab_maintenance'), icon: <Wrench size={18} /> },
    { id: 'repairs', label: t('transport_tab_repairs'), icon: <ShieldCheck size={18} /> },
    { id: 'fuel', label: t('transport_tab_fuel'), icon: <Activity size={18} /> },
    { id: 'profile', label: t('transport_tab_profile'), icon: <FileText size={18} /> },
    { id: 'missions', label: t('transport_tab_missions'), icon: <Globe size={18} /> },
    { id: 'charts', label: t('transport_tab_charts'), icon: <BarChart3 size={18} /> },
    { id: 'alerts', label: t('transport_tab_alerts'), icon: <AlertCircle size={18} /> },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg)] py-8 px-4 md:px-8" dir={settings.language === 'ar' ? 'rtl' : 'ltr'}>
      <div className="max-w-[1600px] mx-auto space-y-6">
        <div className="space-y-4">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="space-y-2">
              <h1 className="text-3xl font-black text-slate-900" style={{ fontFamily: settings.headingFont }}>
                {t('hub_transport')}
              </h1>
              <p className="text-sm text-slate-600 max-w-3xl">{t('transport_page_description')}</p>
            </div>
            <div className="flex items-center gap-3">
              <ExpandableSearch value={searchTerm} onChange={setSearchTerm} placeholder={t('transport_search_placeholder')} />
            </div>
          </div>

          <div className="rounded-[32px] border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-3">
                <div className="rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-700">
                  {t('transport_filters_title')}
                </div>
                <button className="rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-700 hover:bg-slate-100">
                  {t('transport_filter_button')}
                </button>
                <button className="rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-700 hover:bg-slate-100">
                  {t('transport_export_button')}
                </button>
              </div>
              <div className="text-sm text-slate-500">{t('transport_sections_label')}</div>
            </div>

            <div className="mt-4 overflow-x-auto rounded-[28px] border border-slate-200 bg-slate-50">
              <div className="flex min-w-[900px] flex-wrap items-center gap-2 px-3 py-3 sm:min-w-full">
                {sections.map((section) => (
                  <button
                    key={section.id}
                    onClick={() => setActiveSection(section.id)}
                    className={`flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${activeSection === section.id ? 'border-accent bg-accent text-white shadow' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'}`}
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-slate-700 shadow-sm">
                      {section.icon}
                    </span>
                    {section.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <section className="space-y-6">
            {activeSection === 'dashboard' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                  {fleetSummary.map((item) => (
                    <div key={item.label} className="neu-flat rounded-[28px] p-6 border border-slate-200">
                      <div className="flex items-center justify-between gap-3 mb-4">
                        <span className="rounded-2xl bg-slate-100 p-3 text-slate-700">{item.icon}</span>
                        <span className="text-xs font-black uppercase tracking-[0.22em] text-slate-500">{item.label}</span>
                      </div>
                      <div className="text-3xl font-black text-slate-900">{item.value}</div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-[1.4fr_1fr] gap-4">
                  <div className="neu-flat rounded-[32px] p-6 border border-slate-200">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-lg font-black text-slate-900">{t('transport_fleet_status_title')}</h3>
                        <p className="text-sm text-slate-500">{t('transport_fleet_status_subtitle')}</p>
                      </div>
                      <div className="text-xs uppercase tracking-[0.2em] text-slate-400">{t('transport_chart')}</div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      {fleetStatus.map((status) => (
                        <div key={status.label} className={`${status.bgClass} rounded-3xl p-4`}>
                          <div className={`text-sm font-semibold ${status.textClass}`}>{status.label}</div>
                          <div className="mt-3 text-2xl font-black text-slate-900">{status.value}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="neu-flat rounded-[32px] p-6 border border-slate-200">
                    <h3 className="text-lg font-black text-slate-900 mb-4">{t('transport_tasks_today_title')}</h3>
                    <div className="space-y-3">
                      {todayTasks.map((task) => (
                        <div key={task.label} className="rounded-3xl border border-slate-200 p-4 flex items-center justify-between">
                          <span className="text-sm text-slate-600">{task.label}</span>
                          <span className="text-xl font-black text-slate-900">{task.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="neu-flat rounded-[32px] p-6 border border-slate-200">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-lg font-black text-slate-900">{t('transport_alerts_title')}</h3>
                      <p className="text-sm text-slate-500">{t('transport_alerts_subtitle')}</p>
                    </div>
                    <span className="text-xs uppercase tracking-[0.2em] text-slate-400">{alerts.length}</span>
                  </div>
                  <div className="space-y-2">
                    {alerts.map((alert) => (
                      <div key={alert} className="rounded-3xl border border-amber-100 bg-amber-50/80 p-4 text-sm text-slate-800">{alert}</div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'vehicles' && (
              <div className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-xl font-black text-slate-900">{t('transport_vehicles_title')}</h2>
                    <p className="text-sm text-slate-500">{t('transport_vehicles_subtitle')}</p>
                  </div>
                </div>
                <div className="grid gap-4">
                  {vehicles.map((vehicle) => (
                    <div key={vehicle.internalId} className="neu-flat rounded-[32px] p-6 border border-slate-200">
                      <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-4">
                        <div className="rounded-3xl bg-slate-50 p-4 flex flex-col items-center justify-center text-center gap-2">
                          <Truck size={40} className="text-sky-600" />
                          <div className="font-black text-slate-900">{vehicle.plate}</div>
                          <div className="text-xs text-slate-500">{vehicle.category}</div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <Stat label={t('transport_vehicle_internal_id')} value={vehicle.internalId} />
                          <Stat label={t('transport_vehicle_brand')} value={vehicle.brand} />
                          <Stat label={t('transport_vehicle_model')} value={vehicle.model} />
                          <Stat label={t('transport_vehicle_year')} value={vehicle.year.toString()} />
                          <Stat label={t('transport_vehicle_color')} value={vehicle.color} />
                          <Stat label={t('transport_vehicle_chassis')} value={vehicle.chassis} />
                          <Stat label={t('transport_vehicle_engine')} value={vehicle.engine} />
                          <Stat label={t('transport_vehicle_type')} value={vehicle.category} />
                          <Stat label={t('transport_vehicle_status')} value={vehicle.status} />
                          <Stat label={t('transport_vehicle_km')} value={`${vehicle.km} km`} />
                          <Stat label={t('transport_vehicle_trips')} value={`${vehicle.trips}`} />
                          <Stat label={t('transport_vehicle_maintenance_count')} value={`${vehicle.maintenanceCount}`} />
                          <Stat label={t('transport_vehicle_maintenance_cost')} value={`${vehicle.maintenanceCost} ${currency}`} />
                          <Stat label={t('transport_vehicle_last_maintenance')} value={vehicle.lastMaintenance} />
                          <Stat label={t('transport_vehicle_next_maintenance')} value={vehicle.nextMaintenance} />
                          <Stat label={t('transport_vehicle_last_driver')} value={vehicle.lastDriver} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeSection === 'add_vehicle' && (
              <div className="neu-flat rounded-[32px] p-6 border border-slate-200">
                <h2 className="text-xl font-black text-slate-900 mb-4">{t('transport_add_vehicle_title')}</h2>
                <div className="grid gap-4 lg:grid-cols-2">
                  <FormField label={t('transport_vehicle_icon')} placeholder={t('transport_enter_icon')} />
                  <FormField label={t('transport_vehicle_image')} placeholder={t('transport_enter_image')} />
                  <FormField label={t('transport_vehicle_plate')} placeholder={t('transport_enter_plate')} />
                  <FormField label={t('transport_vehicle_plate_type')} placeholder={t('transport_enter_plate_type')} />
                  <FormField label={t('transport_vehicle_chassis')} placeholder={t('transport_enter_chassis')} />
                  <FormField label={t('transport_vehicle_model')} placeholder={t('transport_enter_model')} />
                  <FormField label={t('transport_vehicle_brand')} placeholder={t('transport_enter_brand')} />
                  <FormField label={t('transport_vehicle_year')} placeholder={t('transport_enter_year')} />
                  <FormField label={t('transport_vehicle_color')} placeholder={t('transport_enter_color')} />
                  <FormField label={t('transport_vehicle_capacity')} placeholder={t('transport_enter_capacity')} />
                  <FormField label={t('transport_vehicle_fuel_type')} placeholder={t('transport_enter_fuel')} />
                  <FormField label={t('transport_vehicle_fuel_consumption')} placeholder={t('transport_enter_fuel_consumption')} />
                  <FormField label={t('transport_vehicle_insurance_number')} placeholder={t('transport_enter_insurance_number')} />
                  <FormField label={t('transport_vehicle_insurance_end')} placeholder={t('transport_enter_insurance_end')} />
                  <FormField label={t('transport_vehicle_inspection')} placeholder={t('transport_enter_inspection')} />
                  <FormField label={t('transport_vehicle_inspection_end')} placeholder={t('transport_enter_inspection_end')} />
                  <FormField label={t('transport_vehicle_service_start')} placeholder={t('transport_enter_service_start')} />
                  <FormField label={t('transport_vehicle_department')} placeholder={t('transport_enter_department')} />
                </div>
              </div>
            )}

            {activeSection === 'checkout' && (
              <div className="neu-flat rounded-[32px] p-6 border border-slate-200">
                <h2 className="text-xl font-black text-slate-900 mb-4">{t('transport_checkout_title')}</h2>
                <div className="grid gap-4 lg:grid-cols-2">
                  <FormLabel label={t('transport_task_number')} value="TR-2026-001" />
                  <FormLabel label={t('transport_task_type')} value={t('transport_task_type_delivery')} />
                  <FormLabel label={t('transport_order_number')} value="PO-9087" />
                  <FormLabel label={t('transport_client')} value="شركة الدعاية" />
                  <FormLabel label={t('transport_location')} value="المنطقة الصناعية - جدة" />
                  <FormLabel label={t('transport_google_maps_link')} value="https://maps.app.goo.gl/example" />
                  <FormLabel label={t('transport_departure_time')} value="08:30" />
                  <FormLabel label={t('transport_expected_return')} value="13:30" />
                  <FormLabel label={t('transport_actual_return')} value="13:20" />
                  <FormLabel label={t('transport_mission_hours')} value="5" />
                  <FormLabel label={t('transport_km_before')} value="43200" />
                  <FormLabel label={t('transport_km_after')} value="43250" />
                  <FormLabel label={t('transport_distance')} value="50 km" />
                  <FormLabel label={t('transport_fuel_before')} value="30 L" />
                  <FormLabel label={t('transport_fuel_after')} value="24 L" />
                  <FormLabel label={t('transport_driver')} value="أحمد علي" />
                  <FormLabel label={t('transport_attendant1')} value="محمد حسن" />
                  <FormLabel label={t('transport_attendant2')} value="سعيد محمود" />
                  <FormField label={t('transport_notes')} placeholder={t('transport_enter_notes')} />
                </div>
              </div>
            )}

            {activeSection === 'trips' && (
              <div className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-xl font-black text-slate-900">{t('transport_trips_title')}</h2>
                    <p className="text-sm text-slate-500">{t('transport_trips_subtitle')}</p>
                  </div>
                </div>
                <div className="overflow-x-auto rounded-[32px] border border-slate-200 bg-white">
                  <table className="min-w-full text-sm text-slate-700">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-4 py-3 text-start">{t('transport_trip_vehicle')}</th>
                        <th className="px-4 py-3 text-start">{t('transport_trip_driver')}</th>
                        <th className="px-4 py-3 text-start">{t('transport_trip_client')}</th>
                        <th className="px-4 py-3 text-start">{t('transport_trip_date')}</th>
                        <th className="px-4 py-3 text-start">{t('transport_trip_type')}</th>
                        <th className="px-4 py-3 text-start">{t('transport_trip_status')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { vehicle: 'هايلكس', driver: 'أحمد علي', client: 'شركة الدعاية', date: '2026-07-15', type: t('transport_task_type_delivery'), status: t('transport_status_on_mission') },
                        { vehicle: 'دينا', driver: 'سعيد محمد', client: 'العميل السعيد', date: '2026-07-15', type: t('transport_task_type_installation'), status: t('transport_status_in_factory') },
                      ].map((row) => (
                        <tr key={`${row.vehicle}-${row.driver}`} className="border-t border-slate-100">
                          <td className="px-4 py-3">{row.vehicle}</td>
                          <td className="px-4 py-3">{row.driver}</td>
                          <td className="px-4 py-3">{row.client}</td>
                          <td className="px-4 py-3">{row.date}</td>
                          <td className="px-4 py-3">{row.type}</td>
                          <td className="px-4 py-3">{row.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeSection === 'drivers' && (
              <div className="space-y-4">
                <h2 className="text-xl font-black text-slate-900">{t('transport_drivers_title')}</h2>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {[
                    { name: 'أحمد علي', id: '1234567890', license: 'نقل ثقيل', licenseType: 'سعودي', licenseExpiry: '2026-11-12', phone: '0501234567', department: 'النقل', status: t('transport_status_on_mission'), trips: 42, violations: 1, accidents: 0, km: 125000 },
                    { name: 'سعيد محمد', id: '0987654321', license: 'خدمات', licenseType: 'سعودي', licenseExpiry: '2027-02-08', phone: '0507654321', department: 'النقل', status: t('transport_status_in_factory'), trips: 38, violations: 0, accidents: 1, km: 98000 },
                  ].map((driver) => (
                    <div key={driver.id} className="neu-flat rounded-[32px] p-5 border border-slate-200">
                      <div className="flex items-center gap-4 mb-4">
                        <div className="h-14 w-14 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-700">{driver.name.slice(0, 1)}</div>
                        <div>
                          <div className="font-black text-slate-900">{driver.name}</div>
                          <div className="text-xs text-slate-500">{driver.department}</div>
                        </div>
                      </div>
                      <div className="space-y-2 text-sm text-slate-600">
                        <div>{t('transport_driver_id')}: {driver.id}</div>
                        <div>{t('transport_license_number')}: {driver.license}</div>
                        <div>{t('transport_license_type')}: {driver.licenseType}</div>
                        <div>{t('transport_license_expiry')}: {driver.licenseExpiry}</div>
                        <div>{t('transport_phone')}: {driver.phone}</div>
                        <div>{t('transport_driver_trips')}: {driver.trips}</div>
                        <div>{t('transport_driver_violations')}: {driver.violations}</div>
                        <div>{t('transport_driver_accidents')}: {driver.accidents}</div>
                        <div>{t('transport_driver_total_km')}: {driver.km} km</div>
                        <div>{t('transport_vehicle_status')}: {driver.status}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeSection === 'crew' && (
              <div className="space-y-4">
                <h2 className="text-xl font-black text-slate-900">{t('transport_crew_title')}</h2>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {[
                    { name: 'محمد حسن', role: t('transport_crew_role_loader'), department: 'النقل', phone: '0501111222', trips: 12, hours: 40 },
                    { name: 'علي محمود', role: t('transport_crew_role_helper'), department: 'النقل', phone: '0503333444', trips: 9, hours: 32 },
                  ].map((crew) => (
                    <div key={crew.name} className="neu-flat rounded-[32px] p-5 border border-slate-200">
                      <div className="font-black text-slate-900 mb-3">{crew.name}</div>
                      <div className="space-y-2 text-sm text-slate-600">
                        <div>{t('transport_crew_role')}: {crew.role}</div>
                        <div>{t('transport_department')}: {crew.department}</div>
                        <div>{t('transport_phone')}: {crew.phone}</div>
                        <div>{t('transport_crew_trips')}: {crew.trips}</div>
                        <div>{t('transport_crew_hours')}: {crew.hours}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeSection === 'maintenance' && (
              <div className="space-y-4">
                <h2 className="text-xl font-black text-slate-900">{t('transport_maintenance_title')}</h2>
                <div className="overflow-x-auto rounded-[32px] border border-slate-200 bg-white">
                  <table className="min-w-full text-sm text-slate-700">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-4 py-3 text-start">{t('transport_maintenance_date')}</th>
                        <th className="px-4 py-3 text-start">{t('transport_maintenance_km')}</th>
                        <th className="px-4 py-3 text-start">{t('transport_maintenance_type')}</th>
                        <th className="px-4 py-3 text-start">{t('transport_maintenance_reason')}</th>
                        <th className="px-4 py-3 text-start">{t('transport_maintenance_center')}</th>
                        <th className="px-4 py-3 text-start">{t('transport_maintenance_cost')}</th>
                        <th className="px-4 py-3 text-start">{t('transport_maintenance_technician')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { date: '2026-06-18', km: '43200', type: t('transport_maintenance_type_oil'), reason: t('transport_maintenance_reason_oil_change'), center: 'مركز النجمة', cost: '1200', technician: 'خالد' },
                        { date: '2026-05-05', km: '42000', type: t('transport_maintenance_type_brakes'), reason: t('transport_maintenance_reason_brake_check'), center: 'مركز الصقر', cost: '820', technician: 'سامي' },
                      ].map((item, index) => (
                        <tr key={index} className="border-t border-slate-100">
                          <td className="px-4 py-3">{item.date}</td>
                          <td className="px-4 py-3">{item.km}</td>
                          <td className="px-4 py-3">{item.type}</td>
                          <td className="px-4 py-3">{item.reason}</td>
                          <td className="px-4 py-3">{item.center}</td>
                          <td className="px-4 py-3">{item.cost} {currency}</td>
                          <td className="px-4 py-3">{item.technician}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeSection === 'repairs' && (
              <div className="space-y-4">
                <h2 className="text-xl font-black text-slate-900">{t('transport_repairs_title')}</h2>
                <div className="grid gap-4">
                  {[
                    { date: '2026-04-02', location: 'طرقات جدة', cause: t('transport_repair_cause_accident'), driver: 'أحمد علي', company: 'شركة التأمين المتحدة', amount: '4500', paid: '3000', duration: '5 أيام' },
                  ].map((repair, index) => (
                    <div key={index} className="neu-flat rounded-[32px] p-5 border border-slate-200">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div><span className="font-black">{t('transport_date')}</span>: {repair.date}</div>
                        <div><span className="font-black">{t('transport_location')}</span>: {repair.location}</div>
                        <div><span className="font-black">{t('transport_repair_cause')}</span>: {repair.cause}</div>
                        <div><span className="font-black">{t('transport_driver')}</span>: {repair.driver}</div>
                        <div><span className="font-black">{t('transport_insurance_company')}</span>: {repair.company}</div>
                        <div><span className="font-black">{t('transport_repair_amount')}</span>: {repair.amount} {currency}</div>
                        <div><span className="font-black">{t('transport_repair_paid')}</span>: {repair.paid} {currency}</div>
                        <div><span className="font-black">{t('transport_repair_duration')}</span>: {repair.duration}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeSection === 'fuel' && (
              <div className="space-y-4">
                <h2 className="text-xl font-black text-slate-900">{t('transport_fuel_title')}</h2>
                <div className="overflow-x-auto rounded-[32px] border border-slate-200 bg-white">
                  <table className="min-w-full text-sm text-slate-700">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-4 py-3 text-start">{t('transport_date')}</th>
                        <th className="px-4 py-3 text-start">{t('transport_station')}</th>
                        <th className="px-4 py-3 text-start">{t('transport_fuel_quantity')}</th>
                        <th className="px-4 py-3 text-start">{t('transport_fuel_price')}</th>
                        <th className="px-4 py-3 text-start">{t('transport_fuel_total')}</th>
                        <th className="px-4 py-3 text-start">{t('transport_fuel_km')}</th>
                        <th className="px-4 py-3 text-start">{t('transport_average_consumption')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { date: '2026-07-10', station: 'البترومين', quantity: '40 L', price: '2.50', total: '100', km: '43100', average: '6.5 L/100km' },
                      ].map((item, index) => (
                        <tr key={index} className="border-t border-slate-100">
                          <td className="px-4 py-3">{item.date}</td>
                          <td className="px-4 py-3">{item.station}</td>
                          <td className="px-4 py-3">{item.quantity}</td>
                          <td className="px-4 py-3">{item.price}</td>
                          <td className="px-4 py-3">{item.total} {currency}</td>
                          <td className="px-4 py-3">{item.km}</td>
                          <td className="px-4 py-3">{item.average}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeSection === 'profile' && (
              <div className="neu-flat rounded-[32px] p-6 border border-slate-200">
                <h2 className="text-xl font-black text-slate-900 mb-4">{t('transport_profile_title')}</h2>
                <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
                  <div className="rounded-[32px] bg-slate-50 p-6 text-center">
                    <div className="h-40 w-40 mx-auto rounded-[28px] bg-white shadow-sm flex items-center justify-center text-4xl text-slate-400">🚚</div>
                    <div className="mt-4 font-black text-slate-900">{t('transport_profile_heading')}</div>
                  </div>
                  <div className="space-y-3">
                    {[
                      { label: t('transport_profile_total_km'), value: '145,000 km' },
                      { label: t('transport_profile_total_hours'), value: '2,450 hrs' },
                      { label: t('transport_profile_total_maintenance_cost'), value: `51,800 ${currency}` },
                      { label: t('transport_profile_total_fuel'), value: `23,600 ${currency}` },
                      { label: t('transport_profile_total_orders'), value: '214' },
                      { label: t('transport_profile_last_location'), value: 'المنطقة الصناعية' },
                      { label: t('transport_profile_status'), value: t('transport_status_on_mission') },
                    ].map((item) => (
                      <div key={item.label} className="rounded-3xl border border-slate-200 p-4 flex justify-between gap-4">
                        <span className="text-slate-600">{item.label}</span>
                        <span className="font-black text-slate-900">{item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'missions' && (
              <div className="space-y-4">
                <h2 className="text-xl font-black text-slate-900">{t('transport_missions_title')}</h2>
                <div className="grid gap-4 xl:grid-cols-2">
                  {[
                    { vehicle: 'هايلكس', driver: 'أحمد علي', client: 'شركة الدعاية', location: 'جدة', departure: '08:30', eta: '13:30', elapsed: '4:20', statusColor: 'bg-emerald-100 text-emerald-800' },
                    { vehicle: 'دينا', driver: 'سعيد محمد', client: 'العميل السعيد', location: 'مكة', departure: '09:00', eta: '14:00', elapsed: '2:15', statusColor: 'bg-sky-100 text-sky-800' },
                  ].map((mission, index) => (
                    <div key={index} className="neu-flat rounded-[32px] p-5 border border-slate-200">
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <div className="text-lg font-black text-slate-900">{mission.vehicle}</div>
                          <div className="text-sm text-slate-500">{mission.driver}</div>
                        </div>
                        <span className={`rounded-full px-3 py-1 text-xs font-black ${mission.statusColor}`}>{index === 0 ? t('transport_status_on_mission') : t('transport_status_in_factory')}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-sm text-slate-600">
                        <div>{t('transport_client')}: {mission.client}</div>
                        <div>{t('transport_location')}: {mission.location}</div>
                        <div>{t('transport_departure_time')}: {mission.departure}</div>
                        <div>{t('transport_expected_return')}: {mission.eta}</div>
                        <div>{t('transport_elapsed_time')}: {mission.elapsed}</div>
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button className="rounded-2xl border border-slate-200 px-4 py-2 text-sm text-slate-700">{t('transport_open_map')}</button>
                        <button className="rounded-2xl border border-slate-200 px-4 py-2 text-sm text-slate-700">{t('transport_call_driver')}</button>
                        <button className="rounded-2xl border border-slate-200 px-4 py-2 text-sm text-slate-700">{t('transport_mission_details')}</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeSection === 'charts' && (
              <div className="space-y-4">
                <h2 className="text-xl font-black text-slate-900">{t('transport_charts_title')}</h2>
                <div className="grid gap-4 xl:grid-cols-2">
                  <div className="neu-flat rounded-[32px] p-6 border border-slate-200">
                    <h3 className="font-black mb-3">{t('transport_chart_vehicles_activity')}</h3>
                    <div className="h-48 rounded-3xl bg-gradient-to-br from-sky-100 to-sky-50" />
                  </div>
                  <div className="neu-flat rounded-[32px] p-6 border border-slate-200">
                    <h3 className="font-black mb-3">{t('transport_chart_costs')}</h3>
                    <div className="h-48 rounded-3xl bg-gradient-to-br from-emerald-100 to-emerald-50" />
                  </div>
                  <div className="neu-flat rounded-[32px] p-6 border border-slate-200">
                    <h3 className="font-black mb-3">{t('transport_chart_fuel')}</h3>
                    <div className="h-48 rounded-3xl bg-gradient-to-br from-orange-100 to-orange-50" />
                  </div>
                  <div className="neu-flat rounded-[32px] p-6 border border-slate-200">
                    <h3 className="font-black mb-3">{t('transport_chart_driver_usage')}</h3>
                    <div className="h-48 rounded-3xl bg-gradient-to-br from-violet-100 to-violet-50" />
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'alerts' && (
              <div className="neu-flat rounded-[32px] p-6 border border-slate-200">
                <h2 className="text-xl font-black text-slate-900 mb-4">{t('transport_alerts_title')}</h2>
                <div className="grid gap-3">
                  {alerts.map((alert) => (
                    <div key={alert} className="rounded-3xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-800">{alert}</div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-3xl border border-slate-200 p-4">
    <div className="text-xs uppercase tracking-[0.18em] text-slate-400 mb-2">{label}</div>
    <div className="text-lg font-black text-slate-900">{value}</div>
  </div>
);

const FormField: React.FC<{ label: string; placeholder: string }> = ({ label, placeholder }) => (
  <label className="space-y-2 text-sm text-slate-700">
    <span className="font-semibold">{label}</span>
    <input className="w-full rounded-3xl border border-slate-200 bg-white p-3 text-sm shadow-sm focus:border-accent focus:ring-2 focus:ring-accent/20" placeholder={placeholder} />
  </label>
);

const FormLabel: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
    <div className="text-xs uppercase tracking-[0.18em] text-slate-400 mb-2">{label}</div>
    <div className="font-black text-slate-900">{value}</div>
  </div>
);

export default Transport;

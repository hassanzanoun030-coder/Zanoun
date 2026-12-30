import common from './common';
import dashboard from './dashboard';
import orders from './orders';
import settings from './settings';
import employees from './employees';
import inventory from './inventory';
import auth from './auth';
import notifications from './notifications';
import reports from './reports';
import costs from './costs';
import email from './email';
import salesReps from './salesReps';
import maintenance from './maintenance';
import accounting from './accounting';

export const localeNamespaces = {
  common,
  dashboard,
  orders,
  settings,
  employees,
  inventory,
  auth,
  notifications,
  reports,
  costs,
  email,
  salesReps,
  maintenance,
  accounting,
};

export default {
  ...common,
  ...dashboard,
  ...orders,
  ...settings,
  ...employees,
  ...inventory,
  ...auth,
  ...notifications,
  ...reports,
  ...costs,
  ...email,
  ...salesReps,
  ...maintenance,
  ...accounting,
};

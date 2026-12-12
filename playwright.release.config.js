import { defineConfig } from '@playwright/test';
import base from './playwright.config.js';

// Release gate: deliberately small, business-critical journeys. The unchanged
// default Playwright configuration remains exhaustive for diagnostics.
// New unique critical regressions belong here; cosmetic variants stay extended.
export default defineConfig({
  ...base,
  testMatch: [
    // Session, account isolation, Guest records and backups
    '**/session-entry-recovery.spec.js',
    '**/scope-recovery.spec.js',
    '**/remaining-workspace-recovery.spec.js',
    '**/account-tasks-sync-230.spec.js',
    '**/backup-phase7.spec.js',
    '**/independent-task-backup-v4.spec.js',
    '**/iphone-settings-cloud-delete-safety.spec.js',
    '**/iphone-transaction-session-isolation.spec.js',
    '**/local-attachments-readonly.spec.js',
    '**/guest-tour-public.spec.js',
    '**/iphone-offline-status.spec.js',
    // Core Moments, Activities, dates, Dashboard and Tasks
    '**/activity-moment.spec.js',
    '**/activity-cover-navigation-summary.spec.js',
    '**/all-date-times.spec.js',
    '**/entry-time-default.spec.js',
    '**/activity-time.spec.js',
    '**/dashboard-summary.spec.js',
    '**/dashboard-moments-activities-audit.spec.js',
    '**/independent-tasks-phase4.spec.js',
    '**/task-editor-actions-230.spec.js',
    '**/task-actions-calendar-230.spec.js',
    // Financial transactions, recurrence and shared discovery
    '**/transaction-payment-phase5.spec.js',
    '**/recurring-plans.spec.js',
    '**/filter-integration.spec.js',
    '**/transaction-filter-values.spec.js',
    '**/applied-filter-edit.spec.js',
    '**/dn-refine-unified-sort.spec.js',
    '**/search-recovery-230.spec.js',
    // Story, PDF and ownership
    '**/moment-story-phase4.spec.js',
    '**/story-ownership-density.spec.js',
    '**/pdf-content-selection.spec.js',
    '**/pdf-cancelled-activities-235.spec.js',
    '**/pdf-studio-phase6.spec.js',
    '**/pdf-studio-searchable-220.spec.js',
    // Essential responsive navigation, forms and feedback
    '**/form-glass.spec.js',
    '**/iphone-toast-feedback.spec.js',
    '**/mobile-audit-followup.spec.js',
    '**/screen-action-labels.spec.js',
    '**/iphone-premium-bottom-dock.spec.js',
    '**/iphone-quick-create-touch-state.spec.js',
    '**/universal-create-desktop-keyboard-230.spec.js',
    '**/desktop-shell.spec.js',
    '**/ux-unsaved-dialog-2026.spec.js',
    // Release information and configuration
    '**/iphone-about-premium.spec.js',
    '**/release-phase9.spec.js',
    '**/code-list-save-recovery-230.spec.js',
    '**/settings-appearance-preferences-230.spec.js',
  ],
});

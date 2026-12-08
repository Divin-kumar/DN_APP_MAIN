/**
 * About.jsx
 *
 * Purpose:
 * Product guidance and release information for the DN app.
 * This screen helps new users understand the key flows and helps existing users keep pace with
 * updates without needing engineering knowledge.
 *
 * Main Responsibilities:
 * - explain the app's major workflows
 * - show release and deployment context
 * - guide users through the app experience
 * - support quick refresh and update checks for the PWA shell
 */
import { BookOpen, ChevronDown, Info, RefreshCw, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import './AboutPremium.css';

const appVersion = import.meta.env.VITE_APP_VERSION || 'dev';
const deployedAt = new Date(import.meta.env.VITE_DEPLOYED_AT);
const buildDate = Number.isNaN(deployedAt.getTime())
  ? 'Not recorded'
  : (() => {
      const parts = new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone: 'Asia/Kolkata',
      }).formatToParts(deployedAt);
      const part = (type) => parts.find((item) => item.type === type)?.value || '';
      return `${part('day')} ${part('month')} ${part('year')} · ${part('hour')}:${part('minute')} IST`;
    })();
const deployEnvironment = import.meta.env.VITE_DEPLOY_ENV || 'Test';
const isDevelopmentHosting = deployEnvironment === 'Firebase development';

// Curated highlights display only while their underlying commits remain unreleased.
const pendingHighlights = [
  { subject: 'Bring finance transactions and repeat dates forward', text: 'Finance shows transactions above the fold. Repeating bills lead with their dates, and editors keep date and Repeat controls together.' },
  { subject: 'Lighten Insights and recurring schedule surfaces', text: 'Insights and repeating schedules use lighter rows, rounded controls, and softer frosted sheets on phones.' },
  { subject: 'Refine Insights and repeating schedules for phones', text: 'Finance opens on the selected month. Bill actions, planned dates and repeating Tasks are easier to scan on phones.' },
  { subject: 'Add monthly Finance reports to Insights', text: 'Insights → Finance shows monthly income, expenses, balance and the transactions behind each category, with CSV export.' },
  { commit: '8ed4a6c12a9f92d8f0d886a8414cfd415e5288bb', text: 'Appearance shows which creation defaults need saving and keeps the draft available if a save fails.' },
  { commit: '99b5b3addc9ba7c773ff332cd92ac89a67f0a80f', text: 'Data & Backup opens bookmarked sections and shows backup feedback beside Export and Restore.' },
  { commit: 'a99454a505fcb491b3f3c001b812bf9583df6561', text: 'Download original stays visible beneath tall photo previews.' },
  { commit: '78fa6b60d019e0ef77402f31fb0db04f3c20fe7d', text: 'Insights shows full milestone names and gives large spending amounts room on phones.' },
  { commit: '8ef4a91db948a04ade92ca9e73e739abbda6433e', text: 'Refine keeps the matching count and actions visible while you edit filters.' },
  { commit: '7a2292e27952854cfd4caff2e0708f02de57b065', text: 'Mobile Search stays in place above the iPhone keyboard, with consistent focus styling and fewer duplicate profile links.' },
  { commit: '29eaececbaf20fb5a22df3690a981951be6ca497', text: 'The floating universal creator is a clear + again, and creation sheets use full-height opening and closing transitions.' },
  { subject: 'fix(iphone): lift search, bare plus and swipe-dismiss sheets', text: 'Search is slightly higher and larger, the movable creator is a bare +, and mobile forms and navigation sheets can be pulled down from the header to close.' },
  { commit: '965373228b12d279d99b9ff8b41914904ae2a78e', text: 'ExpenseTracker is now DN Development, separately from the protected production site.' },
  { commit: 'fe96c679c0a812f72633ee5dfb632c0dac6c161e', text: 'OldVersion builds publish automatically to Development without blocking E2E, unit, lint or audit steps.' },
];

const guideItems = [
  { title: 'Home', description: 'A short personal greeting welcomes you. Home shows Viewing sample data while Explore DN is active. Sample records are stored separately from your own Guest records. Moments and Activities each have small Upcoming and On This Day controls beside their heading and Hide button. Tap an Activity for Detail; deliberately swipe left to complete or reopen it, or use Activity options. In Code Lists, each Moment type has separate Show Moments on Dashboard and Show Activities on Dashboard switches. You can also hide either entire Dashboard section.' },
  { title: 'Navigate & create', description: 'On a phone, tap the blue + to navigate or create. Double-tap it to go Back. Drag it to move it and choose Return to dock to reset its position. Pull a mobile sheet down from the top to close it. Task and Transaction forms put Moment and Activity side by side, with Repeat below them where available.' },
  { title: 'Tasks', description: 'Use universal + → Task for a standalone or Moment-linked Task. Tap or swipe Task rows for actions. Choose All Tasks, In progress or Completed above the list to switch status while keeping your search and other filters. Dashboard Task rows show days away or overdue and highlight the matching Task in its regular list. Sign in for account sync or keep Guest Tasks on this device. Task defaults live in Settings → List defaults, and backups include independent Tasks.' },
  { title: 'Moments', description: 'Create and search your Moments in one list. The compact Filters panel remembers your last choices automatically. Choose a field, a simple comparison and a value; add another filter when needed. The list starts with Event date from oldest to newest; choose Event date, Name or Status and change the direction in the same panel. Clear search keeps your filters and sorting. Reset in Refine restores your saved list defaults. Use a Moment’s actions for Edit, PDF Studio, Archive or Delete.' },
  { title: 'Moment workspace', description: 'Move between Story, Activities, Transactions, Gallery and PDF Studio using one compact section row. Story presents your Moment as a Journal, Diary or Tasks view. Moment Activity cards share the same swipe actions as global Activities; open Detail to edit individual Diary and Journal entries. Moment Transactions shows existing income and expenses with totals for the matching filtered rows. Manage existing records from Transactions under Profile. Use the universal + to add items; Attachment is available there while a Moment is open.' },
  { title: 'Activities', description: 'Open Activities from the main navigation to see tasks across Moments. Open Refine for sorting and filters; ordinary filter rules use one row while older multi-choice filters retain a touch-safe value lane. Open an Activity and use + → Add entry to add another dated note to that Activity. More options in the editor holds Description, Date, Time and Priority. Reopen a completed Activity before editing it. Diary days support the same swipe actions as other Activities. Open Detail for its linked cover, description, finance and original files. Pinch the cover or open Reposition for zoom buttons, Reset and drag, then Done or Cancel. Swipe left deliberately on a list card to complete or reopen it; Activity options also offers Edit, Cancel/Restore and confirmed Delete.' },
  { title: 'Writing and greetings', description: 'Write with visible formatting on phones and computers. Select text for compact styling tools, or use keyboard shortcuts. Earlier Memories remain safe, read-only reflections in Story; personalized greeting cards have a matching preview and HTML download.' },
  { title: 'Attachments', description: 'Use + inside a Moment to keep an original photo or file up to 10 MB, optionally with an Activity. Photos preview in Story, Activity Detail and Gallery. Identical originals share one stored file. All new originals stay in this browser, separately for each account or Guest. Only filenames and reference details sync to an account. Download a backup to move or recover originals; no paid cloud file storage is used for new saves. Older file details cannot recover an original that was never stored.' },
  { title: 'PDF Studio', description: 'Open PDF Studio from a Moment, its actions or the Dashboard. Choose a Story format, design and Light or Dark page theme, page spacing, activity/day pagination and included sections, then use Update preview and download the PDF. When the panels stack, you can also update the PDF directly from Preview. Optional Searchable writing adds a text layer; image-based pages remain the visual source. Original photos stay in their current browser scope. Use a recovery backup to preserve editable records and original files.' },
  { title: 'Transactions', description: 'Use universal + to add income or expenses, optionally linked to a Moment or Activity. It presets the current Moment or Activity Detail. Edit or delete existing transactions in Transactions under Profile; Activity and Moment histories are read-only. Search or use friendly filters, then sort by Date, Amount or Title in either direction. Export CSV saves exactly the matching records in their displayed order, including search and Refine conditions. History starts newest first. Income, Expense and Balance follow all filters and search on this page and in Moment Transactions. Add your own payment choices in Settings → Code Lists → Payment Methods.' },
  { title: 'Insights', description: 'Open Insights under Profile and choose Finance to see monthly income, expenses and balance. Choose a reporting month or open Compare months for the year table. In Breakdown, tap a category to filter the date-grouped transactions. Use CSV to download the rows. The Overview JSON report is separate from a recovery backup.' },
  { title: 'Settings and backup', description: 'Open Settings under Profile. Appearance manages theme and Story/PDF designs; List defaults manages saved sorting and filters for Moments, Activities, Transactions and Tasks. Code Lists manages your choices. Export a JSON backup with original files. You can cancel backup preparation. Review the restore summary before importing a backup. Notifications is Coming Soon; saved preferences and Reminder Presets are retained.' },
];

// Documented product milestones, not an automatic log of GitHub commits.
// v2.0.1 had a public worker version but no independently verified per-patch feature log.
const versionHistory = [
  {
    version: '2.3.15',
    title: 'Security and smoother mobile reading',
    summary: 'Dependency security updates, refined motion and more reliable Story and PDF navigation.',
    highlights: [
      'Security maintenance updates the web dependencies without changing your saved records.',
      'Journal, Tasks and transaction feedback use refined animations and respect Reduce Motion.',
      'Moment sections and PDF Studio preserve reading positions more reliably on phones.',
    ],
    changes: [
      'Responsive layout improvements keep mobile controls, forms and PDF preview clear of overlapping navigation.',
      'Existing backup, offline recovery and original photo workflows remain available.',
      'The development security audit and manual acceptance passed before preparing this release.',
    ],
  },
  {
    version: '2.3.14',
    title: 'Saved shortcuts, draft protection and offline recovery',
    summary: 'Return to a bookmarked task after sign-in, keep edits when saving fails, and reopen Guest offline.',
    highlights: [
      'Sign-in preserves the action and section you opened. The backup guide helps you find Guest records left on this device.',
      'Once DN has saved its offline screens, you can log out, return to Guest and reach Home without a connection.',
      'Moment editing preserves linked records. Tasks and Insights offer a retry when their data cannot load.',
    ],
    changes: [
      'Task, Moment and Transaction forms protect drafts and keep their actions accessible on smaller screens.',
      'Dashboard, lists and financial screens give clearer keyboard focus and feedback after filtering, saving or closing a sheet.',
      'Reopening a bookmark online checks for the current release.',
    ],
  },
  {
    version: '2.3.13',
    title: 'Compact upcoming bills and easier mobile forms',
    summary: 'Upcoming expenses uses two lines per bill. Save and Cancel stay within reach on small screens.',
    highlights: [
      'Each upcoming bill groups its name, date, repeat frequency and amount above its payment and schedule actions.',
      'Moment, Activity, Task and Transaction forms keep their actions visible when the phone keyboard opens.',
      'A confirmation with a View action gives you more time to open your saved record.',
    ],
    changes: [
      'Find Record payment, Edit, Skip and End repeat on the second line of each upcoming bill.',
      'Confirmation messages pause their dismissal while their action has keyboard focus or the pointer is over it.',
      'The Refine button returns to its usual appearance as soon as the sheet closes.',
    ],
  },
  {
    version: '2.3.12',
    title: 'Glassy forms, recurring schedules and Finance reports',
    summary: 'Task and Transaction forms are easier to scan, with repeat controls and clearer monthly Finance reports.',
    highlights: [
      'More options and its summary sit on one line. Moment and Activity sit side by side, with Repeat directly below when available.',
      'Form labels and buttons match the app typography. Menus, Settings navigation, the Finance summary and PDF Studio controls share the glass finish in light and dark mode.',
      'Set up recurring Tasks and expense plans. Record payments from Upcoming expenses and review the next due date.',
      'Insights → Finance shows month-by-month totals, category breakdowns and transactions grouped by date, with CSV export.',
    ],
    changes: [
      'Task and Transaction forms pair their Moment and Activity links. Date and Time stay together, and More options expands in place.',
      'On phones, create sheets open from the + menu with a quick handoff. Save and Cancel sit below the fields and stay reachable when the keyboard opens.',
      'Complete or skip a repeating Task to move to its next occurrence. Upcoming expenses keeps Record payment, Edit, Skip and End repeat within one sheet.',
      'Finance reports show recorded transactions for the selected month. Compare months for a year view or open a category to review the matching transactions.',
    ],
  },
  {
    version: '2.3.11',
    title: 'Easier search, settings and reading on iPhone',
    summary: 'The latest development refinements for finding records, changing defaults and reading your memories.',
    highlights: [
      'Search and Refine are easier to use, with a Clear search action when a list has no matches.',
      'Appearance, Code Lists and Data & Backup give clearer navigation and save feedback.',
      'Dashboard, Tasks, Transactions and Insights are easier to read on phones.',
      'Story photos keep their original proportions, and PDF Studio opens each selected page at its start.',
    ],
    changes: [
      'Search and Refine use clearer sort directions, keep the result count visible, and support keyboard navigation and clearing in searchable dropdowns.',
      'Dashboard Tasks and the Tasks list use matching date tiles. Activity context, Transaction details and Insights milestones are easier to read.',
      'Appearance shows which creation defaults need saving. Code Lists and Data & Backup remember section links and show feedback beside the relevant controls.',
      'Story writing is easier to read on phones. Original attachment downloads stay accessible under tall previews. PDF Studio improves keyboard focus, page announcements and narrow-screen controls.',
      'About puts earlier releases behind one expandable history. The development change list starts fresh from the verified production build.',
    ],
  },
  {
    version: '2.3.10',
    title: 'Refined glass and comfortable iPhone controls',
    summary: 'Lightly frosted mobile sheets, a more compact profile menu and smoother dismissal across DN.',
    highlights: [
      'Bottom sheets use subtle glass in light and dark mode, with text and controls remaining fully readable.',
      'The top-right profile dropdown is narrower and lightly frosted, without shrinking touch targets.',
      'Action menus close smoothly, and downward dismissal works from safe areas of mobile sheets.',
      'Search stays above the iPhone keyboard and the classic blue + keeps its existing gestures.',
    ],
    changes: [
      'Shared mobile sheets — A near-opaque frosted surface adds gentle blur without fading children or changing desktop layout. The Close button and guarded swipe-to-dismiss continue to work.',
      'Profile — The account popover is reduced to 248px maximum, with compact spacing, preserved 44px options and a subtle blurred backdrop.',
      'Motion — Moment, Activity, Task and Transaction actions finish their reverse animation before an editor or route replaces the menu.',
      'Search & navigation — The iPhone keyboard dock follows the visual viewport and leaves Search visible. The blue + retains single-tap Navigate & Create, double-tap Back and drag-to-reposition.',
      'Scope — The suggested long-press + action wheel was cancelled. No records, authentication, attachments, totals, PDFs, backups or account boundaries were changed.',
    ],
  },
  {
    version: '2.3.9',
    title: 'Smoother iPhone navigation and actions',
    summary: 'Clearer Search, the classic blue + with double-tap Back, and natural motion across forms and action menus.',
    highlights: [
      'Search and Refine sit higher; the blue circular + stays aligned and supports double-tap Back.',
      'Pull a mobile navigation or creation sheet down from its handle or header to close smoothly.',
      'Moment, Activity, Task and Transaction action menus now enter and leave with coordinated motion.',
    ],
    changes: [
      'Search & creation — Enlarged the glass Search/Refine controls to 50px and moved the dock higher. The draggable creator is a 52px blue circle with a centered white + and no outer ring. Single tap opens Navigate & Create; double-tap goes Back within DN, with a safe fallback for direct links. Keyboard access remains immediate.',
      'Mobile sheets — Navigation and creation forms use a full-height transition. Pull the top handle or header down to close; short drags return the sheet to place. Input scrolling, Cancel, Escape and unsaved-data boundaries stay unchanged.',
      'Swipe actions — Removed competing CSS and Framer Motion animations across Moments, Activities, independent Tasks and editable Transactions. Menus animate as anchored popups while record cards remain stationary.',
      'Preview & accountability — DN Development now lives on the separate ExpenseTracker Hosting site and records every unreleased OldVersion commit in Settings → About. Production displays released highlights only; development resets its pending ledger after this published release.',
      'Data safety — Existing records, original photos and files, account synchronization, payment totals, Story and PDF exports, filter preferences and recovery backups are preserved. Reduced Motion is respected.',
    ],
  },
  {
    version: '2.3.8',
    title: 'Full-height mobile pages',
    summary: 'The final blank strip left by the old mobile navigation is removed.',
    highlights: [
      'About, Settings and other mobile pages now scroll without the old 88px reserved gap.',
      'Search and Refine keep their compact glass controls and the independent + remains available.',
    ],
    changes: ['This corrects only the mobile scroll container. Saved records, original attachments, PDFs, navigation actions and desktop layout are unchanged.'],
  },
  {
    version: '2.3.7',
    title: 'No blank search space on mobile',
    summary: 'Search-free screens reclaim the unused dock spacing.',
    highlights: ['Pages without Search now use the full available scrolling area.', 'The floating + remains accessible while Search and Refine stay unchanged on list pages.'],
    changes: ['This is a mobile layout correction only; saved data, navigation, filters, PDFs and desktop behavior are unchanged.'],
  },
  {
    version: '2.3.6',
    title: 'Lighter navigation and glass search',
    summary: 'Compact mobile discovery, a clean floating + and full-flow pages.',
    highlights: ['Search-free screens no longer reserve a blank toolbar or ring.', 'Search and Refine have softly frosted controls in both themes.'],
    changes: ['Navigation, creation, drag/redock and saved search and filters stay unchanged.', 'Desktop, finance, Story, PDFs, records, sync and backups are unaffected.'],
  },
  {
    version: '2.3.5',
    title: 'Cancelled activities stay out of PDFs',
    summary: 'PDF previews and downloads now exclude cancelled activities in every format.',
    highlights: ['Journal, Diary and Tasks PDFs omit cancelled activities and their linked files.'],
    changes: ['Saved records, original attachments and Story views remain unchanged. Restore an activity to include it in future PDFs.'],
  },
  {
    version: '2.3.4',
    title: 'Clearer Stories, consistent Settings and smoother Tasks',
    summary: 'An iPhone-focused polish for reading, everyday settings and Task navigation.',
    highlights: [
      'Story has clearer dates, comfortable title links and matching light/dark reading details.',
      'Settings uses consistent headings, labels and supporting text.',
      'Tasks show linked Activities and keep search uninterrupted after Dashboard navigation.',
    ],
    changes: [
      'Story — Improved Journal, Diary and Tasks metadata, touch targets, native dark controls, quoted writing, inline code and keyboard focus across all three designs.',
      'Settings — Unified text hierarchy across the main page, Appearance, Code Lists and List defaults. Data guidance explicitly includes Tasks.',
      'Tasks — Clearer date/time badges and completion feedback, linked Activity context, preserved alternate Moment links, stable search focus and protected pending saves.',
      'Preservation — Existing records, original attachments, Task sync, filtering, backups and PDF output keep their established behavior.',
    ],
  },
  {
    version: '2.3.3',
    title: 'Everyday refinements and gentle motion',
    summary: 'Quicker Task entry, calmer cards and thoughtful transitions across Moments, Gallery and filters.',
    highlights: [
      'Create Tasks from + without leaving your page, with a suggested due date.',
      'Cleaner Dashboard, Moment and Activity cards with swipe actions.',
      'Gentle Gallery, navigation and filter animations that respect Reduce Motion.',
    ],
    changes: [
      'Tasks — New Tasks suggest today as a due date. Additional priority, notes and links are under More options; universal + saves without leaving the current page and offers View.',
      'Dashboard — Tasks are hidden initially unless you previously chose Show. When shown, four Task rows are visible and the rest scroll within their own area.',
      'Moments & Activities — Completed cards use a light green tick and swipe actions instead of extra three-dot buttons. Activity descriptions start collapsed without changing saved writing.',
      'Attachments — Use universal + to add original files from Activity Detail and Moment workspaces, preserving original bytes and Activity links.',
      'Motion — Moment cards flow into Story headers, Gallery photos expand into previews, + rotates to close, navigation indicators glide, filter chips settle, and successful loads and saves enter gently.',
      'Accessibility & data — Reduce Motion is respected. Existing records, original attachments, account sync, backup, finance, Story/PDF outputs and keyboard controls are preserved.',
    ],
  },
  {
    version: '2.3.2',
    title: 'Clearer Task navigation and tactile filters',
    summary: 'A focused iPhone fix for Task deep links and visibly draggable filter cards.',
    highlights: [
      'Dashboard Tasks open the Task list instead of a full-screen action sheet.',
      'The selected Task is highlighted, without changing your saved filters.',
      'Hold or drag a filter to lift it, move it and see its drop target.',
    ],
    changes: [
      'Dashboard navigation — Tapping a Task takes you to its highlighted row in the Task module. No large Task actions overlay or Done, Edit, Close controls appear automatically.',
      'Filtered Task links — If your current Refine settings hide that Task, it is temporarily featured in the list with an explanation. Saved filter choices are unchanged.',
      'Filter drag and drop — Hold or move the grip to visually lift the condition card, slide it across its siblings and release over a highlighted destination. The change applies only on drop.',
      'Accessibility — Keyboard arrow reordering, reduced-motion settings, readable filter values and touch-safe legacy multi-choice rules remain supported.',
      'Data safety — Task statuses, other records, links, personal photos, finance and PDF exports are unaffected.',
    ],
  },
  {
    version: '2.3.1',
    title: 'Smoother Tasks and filters',
    summary: 'Focused iPhone refinements to the Dashboard, Task navigation and saved list controls.',
    highlights: [
      'Dashboard Tasks show days away or overdue, and open in Tasks.',
      'Applied filters stay on one line with inline +N and drag-to-reorder.',
      'Task sorting and filters now appear in Settings → List defaults.',
    ],
    changes: [
      'Dashboard — Displays due-day countdowns and the same priority flags as Tasks. Tapping a row opens the Task module rather than completing the Task.',
      'Filters — Applied conditions stay on one horizontal rail, and +N reveals the remaining chips in place. Drag handles reorder siblings without changing AND/OR semantics.',
      'Refine — Ordinary filter configurations stay on a single lightweight row on mobile. Older multi-choice filters retain a second value lane so every control remains tappable.',
      'Settings — List defaults includes all six independent Task sorts and Task-specific filters. Task Refine Reset stages saved defaults until Show results.',
      'Recovery — Existing Task, Moment, Activity, finance and attachment data is unchanged. Older three-list preference backups remain restorable.',
    ],
  },
  {
    version: '2.3.0',
    title: 'Clearer everyday use, connected Tasks',
    summary: 'Since 2.2.0: a calmer phone experience, account Tasks and more consistent Story and PDF controls.',
    highlights: [
      'Cleaner Tasks, filters and Settings on small screens.',
      'Independent Tasks with account sync and backup support.',
      'Story dark mode and a separate Light or Dark PDF page theme.',
    ],
    changes: [
      'Tasks — Create standalone Tasks or link them to a Moment or Activity. Compact date/time squares and priority flags keep rows clear; tap or swipe for actions. Counts follow the applied filters and search.',
      'Account sync & recovery — Signed-in Tasks use live account updates. Task backups and Guest transfer preserve existing matching IDs; failed saves keep the draft, and switching accounts clears the previous list.',
      'Filters & sorting — Phone sort choices use two centered columns with visible direction arrows. Filter labels wrap, remove buttons have their own space, and Refine keeps changes pending until applied.',
      'Settings — Dedicated Appearance and grouped List defaults make choices easier to find. Appearance actions share one row; Code Lists has a sticky shortcut bar, softer rows and recoverable Add/Rename drafts.',
      'Story & PDF — Story follows the app theme across designs. PDF Studio adds Light or Dark pages, clearer preview-update feedback and more reachable phone controls; update the preview before downloading.',
      'Phone navigation & forms — Moment titles and workspace tabs fit more reliably. Search, dropdowns, date/time fields and keyboard access receive focused readability and interaction fixes.',
      'Data continuity — Existing Moments, Activities, writing and original files keep their roles. Independent Tasks remain separate from Story/PDF chapters; removing a linked parent retains the Task.',
    ],
  },
  {
    version: '2.2.0',
    title: 'A more beautiful home for your memories',
    summary: 'Refined Story reading and PDF Studio designs, pagination and export quality.',
    changes: [
      'Story pages have Heritage, Editorial and Minimal designs, with clearer writing in both light and dark mode.',
      'PDF Studio has premium visual choices, searchable writing (optional), and Standard, Enhanced and experimental Print draft page quality.',
      'Natural flow, New day, new page, and New activity, new page keep same-day writing together when selected; a continuation is never treated as a separate Activity.',
      'Included content stays collapsed until opened, and PDF page numbers, cover numbering and long-book navigation are adjustable.',
      'A lone original photo fits on the current PDF page when enough writable space remains; the original file is never altered.',
      'Activity Detail presents cleaner attachments, readable writing and Date/Time aligned in a single mobile row.',
    ],
  },
  {
    version: '2.1.4',
    title: 'Independent Activities and a cleaner writing flow',
    summary: 'One clear place to add each Activity, with a lighter mobile date and time row.',
    changes: [
      'Journal, Diary and Tasks create independent Activities, even on the same date; older records and their links remain accessible.',
      'Use the Activity Detail + menu to add dated writing to the same Activity, without another nested Activity.',
      'Story and PDF Studio show continued writing as flowing paragraphs with appropriate date and time headings.',
      'New and Edit Moment forms always show Moment Name and Type immediately; Date and optional Time stay under More options.',
      'Date and Time controls stay side by side with a compact Clear time action, including on narrow mobile screens.',
      'Compact iPhone layouts refine Activity metadata and Transactions scrolling above the bottom navigation dock.',
    ],
  },
  {
    version: '2.1.3',
    title: 'Filtered transaction export and quieter editing',
    summary: 'Export the exact transaction view and see defaults before opening More options.',
    changes: [
      'Export CSV downloads only the transactions matching current search, Refine conditions and sort order.',
      'CSV includes details and linked Moment/Activity names with spreadsheet-safe text.',
      'Activity and Transaction forms preview date, time and selected links under More options.',
      'Activities show Diary and Journal dates as writing dates instead of task deadlines.',
    ],
  },
  {
    version: '2.1.2',
    title: 'Journal editing that matches creation',
    summary: 'New and Append are now available when editing Journal memories and continuations.',
    changes: [
      'Journal editors now show the same New entry or Append to existing entry selector used when creating a memory.',
      'Existing memories can be continued in another Journal entry while preserving original photo and transaction references.',
      'Appended Journal entries can remain attached, move to another entry or become separate memories without changing parent transaction ownership.',
      'The same editing controls appear across Activities, Dashboard and Activity Detail; the Guest tour explains the new choices.',
    ],
  },
  {
    version: '2.1.1',
    title: 'Thoughtful writing, consistent actions',
    summary: 'The same clear controls for Diary and Journal entries, with more readable Journal pages.',
    changes: [
      'Diary day Activities and individual Diary entries offer Complete, Reopen, Cancel, Restore and Edit through the familiar three-dot menu.',
      'Appended Journal entries also have their own three-dot actions and completion state, without becoming duplicate Activities.',
      'Standalone and appended writing use the same Activity fields; prefilled date, time and priority stay under More options.',
      'Diary entries retain their parent day date while allowing edits to their writing, time and priority.',
      'Journal chapter and continuation headings now stand out clearly above their prose.',
    ],
  },
  {
    version: '2.1.0',
    title: 'An iPhone-first DN',
    summary: 'Cleaner navigation, contextual creation and a quieter writing experience.',
    changes: [
      'The five-position bottom dock centers universal + beside Dashboard, Activities, Moments and Transactions.',
      'One contextual form each for Moments, Activities and Transactions hides prefilled details in More options, while keeping them editable.',
      'Journal continuations flow into the original memory instead of appearing in a separate box. New and Append remain explicit choices.',
      'Refine controls, saved list defaults, compact financial totals and photo-led Activity cards share a consistent mobile design.',
      'Data & Backup has a dedicated page for local backups, recovery and carefully confirmed data-management actions.',
    ],
  },
  {
    version: '2.0.3',
    title: 'Connected planning and finances',
    summary: 'More control over dates, payment choices and the numbers in your lists.',
    changes: [
      'New Moment, Activity and Transaction dates can include the current local time; clear or adjust it as needed.',
      'Date filtering includes the whole selected day, while saved times determine the order of entries on that day.',
      'Payment methods can be customized in Code Lists; Income, Expense and Balance reflect active search and filters.',
    ],
  },
  {
    version: '2.0.2',
    title: 'Time-aware activities',
    summary: 'Plan multiple Activities on the same day without losing their order.',
    changes: [
      'Activities support an optional time alongside their date, including a Clear time choice.',
      'Same-day chronology remains consistent in Story, filtered lists and exported PDF pages.',
      'Filter controls and the mobile date/time row were refined for easier scanning.',
    ],
  },
  {
    version: '2.0.1',
    title: 'Early 2.0 maintenance',
    summary: 'This version was observed in the live app, but a verified per-patch feature list was not preserved.',
    changes: [
      'The individual changes for v2.0.1 are not documented precisely enough to list as confirmed release notes.',
      'See v2.0.0 for the documented foundation of the DN 2.0 experience.',
    ],
  },
  {
    version: '2.0.0',
    title: 'The DN 2.0 foundation',
    summary: 'A connected home for life Moments, writing, Activities and finances.',
    changes: [
      'Moment Story offers Journal, Diary and Tasks presentations, with Gallery and PDF Studio alongside them.',
      'Activities, earlier Memories, linked original photos and documents stay connected to their Moment.',
      'One Transactions experience records income and expenses with Cash and Online payment choices.',
      'Recovery backups carry supported records, settings and local original-file bytes; Guest examples let you explore safely.',
      'Notifications remain Coming Soon. Existing reminders and preferences are preserved.',
    ],
  },
];

const versionNumbers = (value) => {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(value || ''));
  return match ? match.slice(1).map(Number) : null;
};
const isAtLeastVersion = (current, baseline) => {
  const a = versionNumbers(current), b = versionNumbers(baseline);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return true;
};
const documentedRelease = versionHistory.find((release) => isAtLeastVersion(appVersion, release.version))
  || versionHistory.at(-1);

const dataInfo = [
  'Personal Guest records stay in this browser until Google sign-in starts transferring them to the account you choose. Export a backup before changing browsers or devices.',
  'Original attachment files stay on this device even when signed in. Clearing browser site data or losing the device can remove originals; cloud filenames cannot recover them. Keep a backup.',
  'Recovery backups include supported records, settings and stored original attachments, with no fixed DN backup size cap. Available browser memory and storage still apply. Missing or corrupted originals stop export. Older metadata-only entries have no file bytes to recover.',
  'Downloaded JSON backups are not encrypted. Store them privately because they can contain personal and financial information.',
  'Refresh app checks for an available app-shell update and reloads the page. It does not clear your saved records or replace a data backup.',
];

export default function About() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash !== '#application-guide') return undefined;
    const frame = requestAnimationFrame(() => {
      const guide = document.getElementById('application-guide');
      guide?.focus({ preventScroll: true });
      guide?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash]);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingLedger, setPendingLedger] = useState(null);

  useEffect(() => {
    if (!isDevelopmentHosting) return undefined;
    const controller = new AbortController();
    fetch('/dn-pending-release.json', { cache: 'no-store', signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Development release log unavailable');
        return response.json();
      })
      .then(result => { if (!controller.signal.aborted) setPendingLedger(result); })
      .catch(() => { if (!controller.signal.aborted) setPendingLedger({ status: 'unavailable' }); });
    return () => controller.abort();
  }, []);

  // The generated ledger is chronological. Keep its complete contents and show the latest work first.
  const pendingCommits = pendingLedger?.status === 'ready' ? [...(pendingLedger.commits || [])].reverse() : [];
  const releaseHighlights = isDevelopmentHosting
    ? versionHistory.find(release => release.version === pendingLedger?.production?.version)
    : documentedRelease;
  const renderRelease = (release) => (
    <details key={release.version} className="dn-about-release-entry" data-version={release.version}>
      <summary>
        <span className="dn-about-release-meta">
          <span className="dn-about-release-version">
            <strong>v{release.version}</strong>
            {appVersion === release.version ? <span className="dn-about-release-status">Installed</span> : null}
          </span>
          <span className="dn-about-release-title">{release.title}</span>
        </span>
        <ChevronDown size={17} strokeWidth={1.9} aria-hidden="true" />
      </summary>
      <div className="dn-about-release-body">
        <p>{release.summary}</p>
        <ul className="about-list compact-list">
          {release.changes.map(item => <li key={item}>{item}</li>)}
        </ul>
      </div>
    </details>
  );
  const hasLatestGesturePolish = pendingCommits.some(commit => commit.title === 'fix(iphone): lift search, bare plus and swipe-dismiss sheets');
  const activeHighlights = pendingHighlights.filter(item =>
    // The newest final-design highlight replaces the older intermediate + note.
    (!hasLatestGesturePolish || item.commit !== '29eaececbaf20fb5a22df3690a981951be6ca497')
    && pendingCommits.some(commit => item.commit ? commit.sha === item.commit : commit.title === item.subject)).slice(0, 5);

  const refreshApp = async () => {
    if (refreshing) return;
    setRefreshing(true);

    const waitForInstalledWorker = (worker) => new Promise((resolve) => {
      if (!worker || ['installed', 'activated', 'redundant'].includes(worker.state)) {
        resolve();
        return;
      }

      let timeoutId;
      const finish = () => {
        window.clearTimeout(timeoutId);
        worker.removeEventListener('statechange', handleStateChange);
        resolve();
      };
      const handleStateChange = () => {
        if (['installed', 'activated', 'redundant'].includes(worker.state)) finish();
      };
      timeoutId = window.setTimeout(finish, 6000);
      worker.addEventListener('statechange', handleStateChange);
    });

    try {
      if ('serviceWorker' in navigator) {
        const serviceWorkers = navigator.serviceWorker;
        const registration = await serviceWorkers.getRegistration();
        if (registration) {
          const previousInstallingWorker = registration.installing;
          await registration.update();
          const installingWorker = registration.installing || previousInstallingWorker;
          if (installingWorker && !registration.waiting) await waitForInstalledWorker(installingWorker);

          const waitingWorker = registration.waiting;
          if (waitingWorker) {
            const controllerChange = new Promise((resolve) => {
              const timeoutId = window.setTimeout(resolve, 2500);
              serviceWorkers.addEventListener('controllerchange', () => {
                window.clearTimeout(timeoutId);
                resolve();
              }, { once: true });
            });
            waitingWorker.postMessage({ type: 'SKIP_WAITING' });
            await controllerChange;
          }
        }
      }
    } catch (error) {
      console.warn('Could not check for an app update before refreshing:', error);
    }

    window.location.reload();
  };

  return (
    <div className="feature-page settings-page about-page dn-premium-about">
      <section className="settings-section about-panel">
        <div className="settings-section-heading">
          <span className="settings-accordion-icon"><Info size={18} /></span>
          <div>
            <h3>Version Information</h3>
          </div>
        </div>

        <div className="about-summary-grid">
          <div className="about-summary-item">
            <span className="about-summary-label">Application</span>
            <strong>DN</strong>
          </div>
          <div className="about-summary-item">
            <span className="about-summary-label">Version</span>
            <strong>v{appVersion}</strong>
          </div>
          <div className="about-summary-item">
            <span className="about-summary-label">Build date</span>
            <strong>{buildDate}</strong>
          </div>
          <div className="about-summary-item">
            <span className="about-summary-label">Environment</span>
            <strong>{deployEnvironment}</strong>
          </div>
        </div>

        <div className="about-refresh-row">
          <div>
            <strong>App updates</strong>
            <span>Check for and apply the latest release.</span>
          </div>
          <button type="button" className="settings-secondary-button about-refresh-button" onClick={refreshApp} disabled={refreshing}>
            <RefreshCw size={15} className={refreshing ? 'is-spinning' : ''} aria-hidden="true" />
            {refreshing ? 'Refreshing…' : 'Refresh app'}
          </button>
        </div>
      </section>

      {isDevelopmentHosting ? (
        <section className="settings-section dn-about-pending" aria-labelledby="dn-about-pending-title">
          <div className="settings-section-heading">
            <span className="settings-accordion-icon"><BookOpen size={18} /></span>
            <div>
              <h3 id="dn-about-pending-title">Pending production</h3>
              <p>Development changes since the last published DN release</p>
            </div>
          </div>
          {pendingLedger === null ? (
            <p className="settings-helper" role="status">Reading the development release log…</p>
          ) : pendingLedger.status !== 'ready' ? (
            <p className="settings-helper" role="status">The commit log could not be verified for this build. Development is available, but release notes are temporarily unavailable.</p>
          ) : (
            <>
              <dl className="dn-about-pending-meta">
                <div>
                  <dt>Development build</dt>
                  <dd><code>{pendingLedger.sourceSha?.slice(0, 7) || 'Unavailable'}</code></dd>
                </div>
                <div>
                  <dt>Last production release</dt>
                  <dd>
                    {pendingLedger.production?.version ? <span>v{pendingLedger.production.version}</span> : null}
                    <code>{pendingLedger.production?.sha?.slice(0, 7) || 'Unavailable'}</code>
                  </dd>
                </div>
              </dl>
              {pendingCommits.length === 0 ? (
                <p className="settings-helper">Everything recorded here is now in production. New development commits will appear automatically.</p>
              ) : (
                <>
                  {activeHighlights.length ? (
                    <ul className="about-list compact-list">
                      {activeHighlights.map(item => <li key={item.commit || item.subject}>{item.text}</li>)}
                    </ul>
                  ) : null}
                  <details className="dn-about-pending-details">
                    <summary><span>{pendingCommits.length} pending {pendingCommits.length === 1 ? 'commit' : 'commits'}</span><ChevronDown size={17} aria-hidden="true" /></summary>
                    <div className="dn-about-pending-list">
                      {pendingCommits.map(commit => (
                        <article className="dn-about-pending-commit" key={commit.sha}>
                          <strong>{commit.title}</strong>
                          <div className="dn-about-pending-commit-meta">
                            <time dateTime={commit.date}>{commit.date ? new Date(commit.date).toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' }) : 'Date unavailable'}</time>
                            <a href={commit.url} target="_blank" rel="noopener noreferrer" aria-label={'View commit ' + commit.sha.slice(0, 7) + ' on GitHub'}>{commit.sha.slice(0, 7)}</a>
                          </div>
                          {commit.details ? <p>{commit.details}</p> : null}
                        </article>
                      ))}
                    </div>
                  </details>
                </>
              )}
            </>
          )}
        </section>
      ) : null}

      <section className="settings-section">
        <div className="settings-section-heading">
          <span className="settings-accordion-icon"><Sparkles size={18} /></span>
          <div>
            <h3>{isDevelopmentHosting ? 'Last production highlights' : `What's New in v${documentedRelease.version}`}</h3>
            {releaseHighlights ? <p>Released in v{releaseHighlights.version}</p> : null}
          </div>
        </div>
        {releaseHighlights ? (
          <ul className="about-list compact-list">
            {(releaseHighlights.highlights || releaseHighlights.changes.slice(0, 3)).map(item => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : <p className="settings-helper">Production release notes are temporarily unavailable.</p>}
      </section>

      <section className="settings-section dn-about-history" aria-labelledby="dn-about-history-title">
        <div className="settings-section-heading">
          <span className="settings-accordion-icon"><BookOpen size={18} /></span>
          <div>
            <h3 id="dn-about-history-title">Version History</h3>
            <p>Release notes for your build and earlier versions</p>
          </div>
        </div>
        {releaseHighlights ? (
          <div className="dn-about-release-list">
            {renderRelease(releaseHighlights)}
            <details className="dn-about-pending-details">
              <summary><span>Earlier releases</span><ChevronDown size={17} aria-hidden="true" /></summary>
              <div className="dn-about-release-list">
                {versionHistory.filter(release => release !== releaseHighlights
                  && isAtLeastVersion(releaseHighlights.version, release.version)).map(renderRelease)}
              </div>
            </details>
          </div>
        ) : null}
      </section>

      <section id="application-guide" tabIndex={-1} className="settings-section"
        aria-labelledby="application-guide-title">
        <div className="settings-section-heading">
          <span className="settings-accordion-icon"><BookOpen size={18} /></span>
          <div>
            <h3 id="application-guide-title">Application Guide</h3>
            <p>How to use DN across key flows</p>
          </div>
        </div>

        <div className="about-guide-grid compact-grid dn-about-guide-accordion">
          {guideItems.map(({ title, description }) => (
            <details key={title} className="about-guide-item compact-item dn-about-guide-entry">
              <summary>
                <h4>{title}</h4>
                <ChevronDown size={17} strokeWidth={1.9} aria-hidden="true" />
              </summary>
              <p>{description}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading">
          <span className="settings-accordion-icon"><Info size={18} /></span>
          <div>
            <h3>Your Data</h3>
            <p>Storage, backups and app updates</p>
          </div>
        </div>
        <ul className="about-list compact-list">
          {dataInfo.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
      <footer className="about-version-footer">DN · v{appVersion} · {deployEnvironment}</footer>
    </div>
  );
}

/**
 * Hire a Drone: Google Ads autopilot
 * ----------------------------------
 * Paste this whole file into Google Ads > Tools > Bulk actions > Scripts,
 * fill in the four settings below, press Authorise, then schedule it Hourly.
 *
 * Every hour it:
 *  1. Builds the campaign the first time: ad groups, keywords, ads and
 *     negative keywords (only adds what is missing, never duplicates).
 *  2. Shows ads ONLY where at least 2 signed-up pilots can reach the job
 *     (read from hireadrone.co). No pilots anywhere = campaign paused.
 *     As pilots join, new areas switch on by themselves.
 *  3. Pauses an ad group when no covered pilot offers that service.
 *  4. Stops spending at the monthly cap and restarts on the 1st.
 *  5. Pauses keywords that spent the limit with no real job request.
 *  6. Blocks junk searches (jobs, courses, toy drones...) as negatives.
 *  7. Emails a short report every morning, and at once when it pauses
 *     or restarts anything.
 *
 * It only touches campaigns whose name contains CAMPAIGN_NAME_CONTAINS,
 * and it never restarts something you paused yourself.
 */

// ===================== SETTINGS (fill these in) =====================
var FEED_KEY = 'PASTE_ADS_FEED_KEY_HERE'; // same value as ADS_FEED_KEY in Vercel
var REPORT_EMAIL = 'PASTE_YOUR_EMAIL_HERE';
var MONTHLY_CAP = 300; // pounds per calendar month, all Hire a Drone campaigns together
var CAMPAIGN_NAME_CONTAINS = 'Hire a Drone';
// ====================================================================

var SITE = 'https://hireadrone.co';
var MIN_PILOTS_PER_AREA = 2; // an area gets ads when this many pilots can reach it
var COUNTRIES = 'uk'; // the ads and landing pages are UK-only for now
var KEYWORD_SPEND_LIMIT = 25; // pause a keyword after this much spend in 30 days with no job request
var REPORT_HOUR = 8; // account time zone
var URL_SUFFIX = 'utm_source=google&utm_medium=cpc&utm_campaign={campaignid}&utm_content={adgroupid}&utm_term={keyword}';

var LABEL_NO_PILOTS = 'HAD paused: no pilots';
var LABEL_BUDGET = 'HAD paused: monthly cap';
var LABEL_SERVICE = 'HAD paused: no pilot offers it';
var LABEL_KEYWORD = 'HAD paused: spend, no jobs';

// Words that mean the searcher wants a job, a course or a drone, not a pilot.
var JUNK_WORDS = [
  'job', 'jobs', 'career', 'careers', 'salary', 'vacancy', 'vacancies', 'hiring', 'apprenticeship',
  'course', 'courses', 'training', 'learn', 'become', 'licence', 'license', 'certificate', 'certification',
  'exam', 'a2', 'gvc', 'flyer', 'caa', 'law', 'laws', 'rules', 'regulations', 'registration',
  'buy', 'sale', 'cheap', 'price of drone', 'toy', 'kids', 'dji', 'mavic', 'mini', 'review', 'reviews',
  'repair', 'parts', 'battery', 'app', 'software', 'pdf', 'fpv', 'racing', 'light show',
  'show', 'simulator', 'game', 'delivery', 'military', 'shot down', 'jammer', 'detection', 'insurance for',
];

var NEGATIVES = [
  '"drone pilot jobs"', '"drone jobs"', '"drone course"', '"drone training"', '"drone licence"',
  '"drone license"', '"flyer id"', '"operator id"', '"gvc"', '"a2 coc"', '"buy drone"', '"drone for sale"',
  '"drone shop"', '"dji"', '"toy drone"', '"drone repair"', '"drone parts"', '"drone insurance"',
  '"drone light show"', '"fpv"', '"drone racing"', '"drone laws"', '"drone rules"', '"drone delivery"',
  '"how to"', '"become a drone pilot"', '"drone pilot salary"',
];

// One ad group per service. The name starts with the service code the site uses.
var AD_GROUPS = [
  {
    service: 'roof-inspection',
    name: 'roof-inspection | Drone roof survey',
    url: SITE + '/uk/roof-inspection',
    keywords: [
      '[drone roof survey]', '"drone roof survey"', '[drone roof inspection]', '"drone roof inspection"',
      '"roof survey drone"', '"roof inspection drone"', '"drone roof survey near me"', '"drone roof survey cost"',
      '"drone survey of roof"', '"drone roof check"',
    ],
    headlines: [
      'Drone Roof Surveys', 'Compare Local Drone Pilots', 'Free To Post Your Job',
      'Up To 5 Quotes, No Obligation', 'No Ladders Or Scaffolding', 'Roof Photos & Video From Above',
      'Typical Cost £180 to £450', 'Post Your Roof Job In 2 Min', 'Drone Roof Inspection',
      'Get Drone Roof Quotes',
    ],
    descriptions: [
      'Tell us the address and what you need. Local drone pilots send you their price.',
      'Free for clients. Compare up to 5 quotes, check each pilot, then choose. No obligation.',
      'Close-up roof photos and video without scaffolding. Typical UK price £180 to £450.',
    ],
  },
  {
    service: 'construction-progress',
    name: 'construction-progress | Construction drone',
    url: SITE + '/uk/construction-progress',
    keywords: [
      '"construction drone survey"', '"construction progress drone"', '"drone construction monitoring"',
      '"construction site drone"', '"drone site progress"', '"construction drone photography"',
      '"drone progress photos"', '[construction drone services]',
    ],
    headlines: [
      'Construction Drone Surveys', 'Site Progress From The Air', 'Compare Local Drone Pilots',
      'Free To Post Your Job', 'Up To 5 Quotes, No Obligation', 'Monthly Progress Flights',
      'Typical Cost £300 to £850', 'Drone Pilots For Your Site', 'Post Your Site In 2 Minutes',
    ],
    descriptions: [
      'Regular progress photos and video for your site. Local drone pilots send you their price.',
      'Free for clients. Compare up to 5 quotes, check each pilot, then choose. No obligation.',
      'One-off or repeat flights for builders and developers. Typical UK price £300 to £850.',
    ],
  },
  {
    service: 'lidar-topographic',
    name: 'lidar-topographic | Drone land survey',
    url: SITE + '/uk/lidar-topographic',
    keywords: [
      '"drone topographic survey"', '"drone land survey"', '"drone surveying services"', '"lidar drone survey"',
      '"drone mapping services"', '"aerial survey drone"', '"drone survey near me"', '[drone survey]',
      '"drone survey company"', '"drone site survey"',
    ],
    headlines: [
      'Drone Land & Topo Surveys', 'LiDAR & Mapping By Drone', 'Compare Local Drone Pilots',
      'Free To Post Your Job', 'Up To 5 Quotes, No Obligation', 'Survey Sites Fast From The Air',
      'Post Your Survey In 2 Min', 'Drone Survey Near You',
    ],
    descriptions: [
      'Topographic, LiDAR and mapping surveys by local drone operators. Tell us the site.',
      'Free for clients. Compare up to 5 quotes, check each pilot, then choose. No obligation.',
      'Typical UK price £900 to £2,800 depending on area and outputs. Get prices first.',
    ],
  },
  {
    service: 'thermal-solar',
    name: 'thermal-solar | Thermal & solar drone',
    url: SITE + '/uk/thermal-solar',
    keywords: [
      '"solar panel drone inspection"', '"thermal drone survey"', '"drone thermal imaging survey"',
      '"solar farm drone inspection"', '"thermal imaging drone"', '"drone heat loss survey"',
    ],
    headlines: [
      'Thermal Drone Surveys', 'Solar Panel Drone Inspection', 'Compare Local Drone Pilots',
      'Free To Post Your Job', 'Up To 5 Quotes, No Obligation', 'Find Faults And Heat Loss',
      'Typical Cost £350 to £950', 'Post Your Job In 2 Minutes',
    ],
    descriptions: [
      'Thermal imaging for solar panels, roofs and heat loss. Local drone pilots quote you.',
      'Free for clients. Compare up to 5 quotes, check each pilot, then choose. No obligation.',
      'Typical UK price £350 to £950. Tell us the site and get prices before you commit.',
    ],
  },
  {
    service: 'any',
    name: 'any | Hire a drone pilot',
    url: SITE + '/uk',
    keywords: [
      '"hire a drone pilot"', '"drone pilot for hire"', '"drone services near me"', '"commercial drone pilot"',
      '"drone operator"', '"drone company near me"', '"hire a drone"', '"drone survey services"',
    ],
    headlines: [
      'Hire A Local Drone Pilot', 'Compare Drone Pilot Quotes', 'Free To Post Your Job',
      'Up To 5 Quotes, No Obligation', 'Surveys, Inspections & Filming', 'Post Your Job In 2 Minutes',
      'Hire a Drone', 'Drone Pilots Near You',
    ],
    descriptions: [
      'Roof surveys, site progress, mapping, thermal and filming. Local drone pilots quote you.',
      'Free for clients. Compare up to 5 quotes, check each pilot, then choose. No obligation.',
    ],
  },
];

var changes = [];
var notes = [];

function main() {
  var campaigns = managedCampaigns();
  if (campaigns.length === 0) {
    notes.push('No campaign name contains "' + CAMPAIGN_NAME_CONTAINS + '". Create one Search campaign with that in its name.');
    finish(null);
    return;
  }

  var feed = fetchFeed();
  for (var i = 0; i < campaigns.length; i++) {
    var campaign = campaigns[i];
    buildCampaign(campaign);
    if (feed) {
      syncLocations(campaign, feed);
      syncServices(campaign, feed);
      pruneKeywords(campaign, feed);
    }
    blockJunkSearches(campaign);
  }
  budgetGuard(campaigns, feed);
  finish(feed);
}

// ---------------------------------------------------------------- helpers

function managedCampaigns() {
  var list = [];
  var it = AdsApp.campaigns()
    .withCondition("campaign.name LIKE '%" + CAMPAIGN_NAME_CONTAINS.replace(/'/g, '') + "%'")
    .withCondition("campaign.status != 'REMOVED'")
    .get();
  while (it.hasNext()) list.push(it.next());
  return list;
}

function ensureLabel(name) {
  if (!AdsApp.labels().withCondition("label.name = '" + name + "'").get().hasNext()) AdsApp.createLabel(name);
}

function hasLabel(entity, name) {
  return entity.labels().withCondition("label.name = '" + name + "'").get().hasNext();
}

/** Pause because of a rule, remembering why, so only this script restarts it. */
function pauseFor(entity, label, what) {
  ensureLabel(label);
  if (entity.isEnabled()) {
    entity.pause();
    entity.applyLabel(label);
    changes.push('Paused ' + what + ' (' + label.replace('HAD paused: ', '') + ')');
  } else if (!hasLabel(entity, label) && hasAnyScriptLabel(entity)) {
    entity.applyLabel(label);
  }
}

/** Restart only if this script paused it for this reason and no other rule still applies. */
function releaseFrom(entity, label, what) {
  if (!hasLabel(entity, label)) return;
  entity.removeLabel(label);
  if (!hasAnyScriptLabel(entity) && entity.isPaused()) {
    entity.enable();
    changes.push('Restarted ' + what);
  }
}

function hasAnyScriptLabel(entity) {
  return entity.labels().withCondition("label.name LIKE 'HAD paused:%'").get().hasNext();
}

function fetchFeed() {
  var url = SITE + '/api/ads/feed?key=' + encodeURIComponent(FEED_KEY) + '&countries=' + COUNTRIES +
    '&min=' + MIN_PILOTS_PER_AREA + '&days=30';
  try {
    var response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (response.getResponseCode() !== 200) {
      notes.push('Could not read pilot data from the site (HTTP ' + response.getResponseCode() + '). Nothing was changed. Check FEED_KEY.');
      return null;
    }
    var data = JSON.parse(response.getContentText());
    return data && data.ok ? data : null;
  } catch (e) {
    notes.push('Could not reach the site: ' + e + '. Nothing was changed.');
    return null;
  }
}

// ---------------------------------------------------------------- 1. build

function buildCampaign(campaign) {
  try {
    campaign.urls().setFinalUrlSuffix(URL_SUFFIX);
  } catch (e) {
    notes.push('Could not set the tracking suffix on ' + campaign.getName() + ': ' + e);
  }

  var existing = {};
  var groups = campaign.adGroups().withCondition("ad_group.status != 'REMOVED'").get();
  while (groups.hasNext()) {
    var g = groups.next();
    existing[g.getName()] = g;
  }

  for (var i = 0; i < AD_GROUPS.length; i++) {
    var spec = AD_GROUPS[i];
    var group = existing[spec.name];
    if (!group) {
      var op = campaign.newAdGroupBuilder().withName(spec.name).withStatus('ENABLED').build();
      if (!op.isSuccessful()) {
        notes.push('Could not create ad group ' + spec.name + ': ' + op.getErrors().join('; '));
        continue;
      }
      group = op.getResult();
      changes.push('Created ad group ' + spec.name);
    }
    addKeywords(group, spec);
    addAd(group, spec);
  }

  // Any ad group the setup wizard made that is not ours is paused, so all spend goes to the plan.
  for (var name in existing) {
    var known = AD_GROUPS.some(function (s) { return s.name === name; });
    if (!known && existing[name].isEnabled()) {
      existing[name].pause();
      changes.push('Paused the wizard ad group "' + name + '" (the script runs its own ad groups)');
    }
  }

  var have = {};
  var negs = campaign.negativeKeywords().get();
  while (negs.hasNext()) have[negs.next().getText().toLowerCase()] = true;
  for (var n = 0; n < NEGATIVES.length; n++) {
    if (!have[NEGATIVES[n].toLowerCase()]) campaign.createNegativeKeyword(NEGATIVES[n]);
  }
}

function addKeywords(group, spec) {
  var have = {};
  var it = group.keywords().get();
  while (it.hasNext()) have[it.next().getText().toLowerCase()] = true;
  for (var i = 0; i < spec.keywords.length; i++) {
    var text = spec.keywords[i];
    if (have[text.toLowerCase()]) continue;
    var op = group.newKeywordBuilder().withText(text).build();
    if (!op.isSuccessful()) notes.push('Keyword ' + text + ' not added: ' + op.getErrors().join('; '));
  }
}

function addAd(group, spec) {
  if (group.ads().withCondition("ad_group_ad.status != 'REMOVED'").get().hasNext()) return;
  var op = group.newAd().responsiveSearchAdBuilder()
    .withHeadlines(spec.headlines)
    .withDescriptions(spec.descriptions)
    .withFinalUrl(spec.url)
    .withPath1('drone')
    .withPath2('quotes')
    .build();
  if (op.isSuccessful()) changes.push('Created the ad for ' + spec.name);
  else notes.push('Ad for ' + spec.name + ' not created: ' + op.getErrors().join('; '));
}

// ---------------------------------------------------------------- 2. pilot areas

function circleKey(lat, lng, radius) {
  return Number(lat).toFixed(2) + ',' + Number(lng).toFixed(2) + ',' + Math.round(radius);
}

function syncLocations(campaign, feed) {
  var what = 'campaign "' + campaign.getName() + '"';
  if (!feed.coverage || feed.coverage.length === 0) {
    // Pause first: a campaign with no areas would show ads everywhere.
    pauseFor(campaign, LABEL_NO_PILOTS, what);
    notes.push('No area has ' + MIN_PILOTS_PER_AREA + '+ pilots yet (' + feed.activePilots + ' active pilots). Ads stay off.');
    return;
  }

  var wanted = {};
  for (var i = 0; i < feed.coverage.length; i++) {
    var c = feed.coverage[i];
    wanted[circleKey(c.latitude, c.longitude, c.radiusKm)] = c;
  }

  // Country or city targets from the setup wizard would add ads where no pilot works.
  var locations = campaign.targeting().targetedLocations().get();
  while (locations.hasNext()) {
    var loc = locations.next();
    loc.remove();
    changes.push('Removed the area "' + loc.getName() + '" (ads now follow pilot areas only)');
  }

  var have = {};
  var prox = campaign.targeting().targetedProximities().get();
  var removed = 0;
  while (prox.hasNext()) {
    var p = prox.next();
    var radiusKm = p.getRadiusUnits() === 'MILES' ? p.getRadius() * 1.609 : p.getRadius();
    var key = circleKey(p.getLatitude(), p.getLongitude(), radiusKm);
    if (wanted[key]) have[key] = true;
    else { p.remove(); removed++; }
  }
  var added = 0;
  for (var k in wanted) {
    if (have[k]) continue;
    var w = wanted[k];
    campaign.addProximity(w.latitude, w.longitude, w.radiusKm, 'KILOMETERS');
    added++;
  }
  if (added || removed) changes.push(what + ': ' + added + ' pilot area(s) added, ' + removed + ' removed');

  releaseFrom(campaign, LABEL_NO_PILOTS, what);
}

// ---------------------------------------------------------------- 3. services

function syncServices(campaign, feed) {
  if (!feed.services) return;
  var groups = campaign.adGroups().withCondition("ad_group.status != 'REMOVED'").get();
  while (groups.hasNext()) {
    var group = groups.next();
    var slug = group.getName().split(' | ')[0];
    if (slug === 'any' || !(slug in feed.services)) continue;
    var what = 'ad group "' + group.getName() + '"';
    if (feed.services[slug] > 0) releaseFrom(group, LABEL_SERVICE, what);
    else pauseFor(group, LABEL_SERVICE, what);
  }
}

// ---------------------------------------------------------------- 4. budget

function budgetGuard(campaigns, feed) {
  var spent = 0;
  for (var i = 0; i < campaigns.length; i++) spent += campaigns[i].getStatsFor('THIS_MONTH').getCost();
  var over = spent >= MONTHLY_CAP;
  for (var j = 0; j < campaigns.length; j++) {
    var what = 'campaign "' + campaigns[j].getName() + '"';
    if (over) pauseFor(campaigns[j], LABEL_BUDGET, what);
    else releaseFrom(campaigns[j], LABEL_BUDGET, what);
  }
  notes.unshift('Spent this month: £' + spent.toFixed(2) + ' of £' + MONTHLY_CAP + (over ? ' (cap reached, ads paused until the 1st)' : ''));
}

// ---------------------------------------------------------------- 5. keywords

function requestsByKeyword(feed) {
  var out = {};
  var list = feed.requests || [];
  for (var i = 0; i < list.length; i++) {
    var k = (list[i].keyword || '').toLowerCase();
    if (!out[k]) out[k] = { requests: 0, quoted: 0, hired: 0 };
    out[k].requests++;
    if (list[i].quoted) out[k].quoted++;
    if (list[i].hired) out[k].hired++;
  }
  return out;
}

function pruneKeywords(campaign, feed) {
  if (!feed.attributionReady) {
    notes.push('Job request tracking is not switched on yet (run supabase/google-ads-2026-12-04.sql). Keywords are not pruned until it is.');
    return;
  }
  var ours = requestsByKeyword(feed);
  var rows = AdsApp.search(
    'SELECT ad_group.id, ad_group_criterion.criterion_id, ad_group_criterion.keyword.text, ' +
    'ad_group_criterion.status, metrics.cost_micros, metrics.conversions ' +
    'FROM keyword_view WHERE campaign.id = ' + campaign.getId() +
    " AND ad_group_criterion.status = 'ENABLED' AND segments.date DURING LAST_30_DAYS"
  );
  ensureLabel(LABEL_KEYWORD);
  while (rows.hasNext()) {
    var row = rows.next();
    var cost = row.metrics.costMicros / 1e6;
    var text = row.adGroupCriterion.keyword.text.toLowerCase();
    var jobs = ours[text] ? ours[text].requests : 0;
    if (cost < KEYWORD_SPEND_LIMIT || jobs > 0 || row.metrics.conversions > 0) continue;
    var it = AdsApp.keywords().withIds([[row.adGroup.id, row.adGroupCriterion.criterionId]]).get();
    if (it.hasNext()) {
      var kw = it.next();
      kw.pause();
      kw.applyLabel(LABEL_KEYWORD);
      changes.push('Paused keyword ' + kw.getText() + ': £' + cost.toFixed(2) + ' in 30 days, no job request');
    }
  }
}

// ---------------------------------------------------------------- 6. junk searches

function isJunk(term) {
  var words = ' ' + term.toLowerCase().replace(/[^a-z0-9 ]/g, ' ') + ' ';
  for (var i = 0; i < JUNK_WORDS.length; i++) {
    if (words.indexOf(' ' + JUNK_WORDS[i] + ' ') !== -1) return true;
  }
  return false;
}

function blockJunkSearches(campaign) {
  var have = {};
  var negs = campaign.negativeKeywords().get();
  while (negs.hasNext()) have[negs.next().getText().toLowerCase()] = true;
  var rows = AdsApp.search(
    'SELECT search_term_view.search_term, metrics.clicks, metrics.cost_micros FROM search_term_view ' +
    'WHERE campaign.id = ' + campaign.getId() + ' AND segments.date DURING LAST_14_DAYS'
  );
  var blocked = [];
  while (rows.hasNext()) {
    var row = rows.next();
    var term = row.searchTermView.searchTerm;
    var neg = '[' + term.toLowerCase() + ']';
    if (have[neg] || !isJunk(term) || neg.length > 82) continue;
    campaign.createNegativeKeyword(neg);
    have[neg] = true;
    blocked.push(term + ' (£' + (row.metrics.costMicros / 1e6).toFixed(2) + ')');
  }
  if (blocked.length) changes.push('Blocked ' + blocked.length + ' junk search(es): ' + blocked.slice(0, 15).join(', '));
}

// ---------------------------------------------------------------- 7. report

function finish(feed) {
  var hour = Number(Utilities.formatDate(new Date(), AdsApp.currentAccount().getTimeZone(), 'H'));
  var lines = [];
  if (changes.length) lines.push('CHANGES', changes.join('\n'), '');
  lines.push('STATUS', notes.join('\n'));
  if (feed) {
    var r = feed.requests || [];
    var quoted = r.filter(function (x) { return x.quoted; }).length;
    var hired = r.filter(function (x) { return x.hired; }).length;
    var cost30 = 0;
    var cs = managedCampaigns();
    for (var i = 0; i < cs.length; i++) cost30 += cs[i].getStatsFor('LAST_30_DAYS').getCost();
    lines.push(
      '',
      'LAST 30 DAYS',
      'Ad spend: £' + cost30.toFixed(2),
      'Real job requests from ads: ' + r.length + ' (quoted by a pilot: ' + quoted + ', hired: ' + hired + ')',
      'Cost per job request: ' + (r.length ? '£' + (cost30 / r.length).toFixed(2) : 'none yet'),
      'Active pilots: ' + feed.activePilots + ', ad areas: ' + (feed.coverage || []).length
    );
    var byKw = requestsByKeyword(feed);
    var kws = Object.keys(byKw).sort(function (a, b) { return byKw[b].requests - byKw[a].requests; });
    if (kws.length) {
      lines.push('', 'JOB REQUESTS BY KEYWORD');
      for (var j = 0; j < Math.min(15, kws.length); j++) {
        lines.push((kws[j] || '(unknown)') + ': ' + byKw[kws[j]].requests + ' request(s), ' + byKw[kws[j]].hired + ' hired');
      }
    }
  }
  var body = lines.join('\n');
  Logger.log(body);
  var sendNow = changes.length > 0 || hour === REPORT_HOUR;
  if (sendNow && REPORT_EMAIL.indexOf('@') > 0 && !AdsApp.getExecutionInfo().isPreview()) {
    MailApp.sendEmail(REPORT_EMAIL, 'Hire a Drone ads: ' + (changes.length ? changes.length + ' change(s)' : 'daily report'), body);
  }
}

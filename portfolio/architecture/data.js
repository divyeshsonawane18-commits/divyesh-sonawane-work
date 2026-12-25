const GH='https://github.com/divyeshsonawane18-commits';
const node=(id,title,kind,desc,file,line,x,y,extra={})=>({id,title,kind,desc,file,line,x,y,...extra});
const edge=(from,to,label='',optional=false)=>({from,to,label,optional});
const projects=[
{
 id:'overview',name:'Engineering atlas',tag:'Portfolio overview',summary:'Explore five code walkthroughs and two product designs. Choose a project to trace a decision, from a Mumbai local leaving the platform to an agent reviewing a brief.',repo:'',version:'Featured projects',snapshot:'Public code and product walkthroughs',stack:['Python','JavaScript','Browser simulation','AI agents'],metrics:[['7','Featured projects'],['5','Code maps'],['2','Product maps']],nodes:[
 node('input','Email thread','input','Fictional pharma briefing conversation.','samples/thread_email.txt',null,0,0,{repo:'BriefAgent'}),
 node('brief','BriefAgent','agent','Converts unstructured briefing emails into validated briefs; uses confidence-based field routing and a human confirmation loop.','briefagent/agent.py',135,1,0,{repo:'BriefAgent',action:'brief'}),
 node('output','Structured brief','output','JSON or Markdown output with fields, missing requirements and completeness.','briefagent/agent.py',107,2,0,{repo:'BriefAgent'}),
 node('golden','Golden dataset','data','Eight fictional test cases used to compare briefing extraction against human-defined expected fields.','datasets/briefing_golden_v1.jsonl',null,0,1,{repo:'AgentEvalLab'}),
 node('eval','AgentEvalLab','agent','Runs BriefAgent through an adapter or scores saved predictions, computes field-level metrics and creates a review queue.','agentevallab/adapters.py',16,1,1,{repo:'AgentEvalLab',action:'eval'}),
 node('review','Report + review','output','Precision, recall, F1, calibration and human corrections. Labels can update a versioned golden dataset.','agentevallab/review.py',65,2,1,{repo:'AgentEvalLab'}),
 node('request','Travel request','input','Plain-language trip request with destination, people, dates, interests and budget.','jatra/agents.py',95,0,2,{repo:'Jatra'}),
 node('jatra','Jatra','agent','A planner coordinates four specialists against a local destination catalogue.','jatra/agents.py',179,1,2,{repo:'Jatra',action:'jatra'}),
 node('plan','Itinerary + trace','output','Trip plan with estimated cost, warnings and an inspectable agent trace.','jatra/agents.py',59,2,2,{repo:'Jatra'}),
 node('rail','RailScope','logic','Independent live train radar beta; provider discovery, caching and quota-aware polling.','projects/RailScope/README.md',1,1,3,{repo:'divyesh-sonawane-work',action:'rail'}),
 node('simulator','Indian Train Simulator','logic','Trace a Virar local from boarding to its first acceleration. The browser runs the physics and renders the train.','dist/app.js',200,1,4,{repo:'Indian-Train-Simulator',action:'simulator'})
 ],edges:[edge('input','brief'),edge('brief','output'),edge('golden','eval'),edge('brief','eval','predictions'),edge('eval','review'),edge('request','jatra'),edge('jatra','plan')],flow:['input','brief','eval','review'],notes:[['BriefAgent ↔ AgentEvalLab','The adapter imports BriefingAgent and includes accepted and confirmation-pending fields in the predictions. The evaluation repository has an optional package dependency on BriefAgent.'],['Jatra is independent','No code-level dependency between Jatra and the briefing projects was found in the reviewed files.'],['Scope','TrainMap India and FunLearn with Tara have product walkthroughs. RailScope remains a separate snapshot of the earlier radar code.']]
},
{
 id:'brief',name:'BriefAgent',tag:'Confidence-routed extraction',repo:'BriefAgent',version:'Package v0.1.0',snapshot:'main · Python source and README',summary:'Transform a messy email thread into the right briefing form, then resolve uncertain and missing values instead of inventing them.',stack:['Python','Dataclasses','Rule extraction','Optional Anthropic SDK'],metrics:[['3','Asset forms'],['3','Confidence bands'],['2','Output formats']],nodes:[
 node('input','Email thread','input','Read from a UTF-8 text file; later messages can override earlier extraction matches.','briefagent/cli.py',19,0,0),
 node('cli','CLI','interface','Parses asset override, interactive mode, JSON, verbose logging and optional LLM extraction.','briefagent/cli.py',19,1,0),
 node('start','BriefingAgent','agent','Starts a BriefSession, detects or accepts asset type, loads the corresponding form and invokes the selected extractor.','briefagent/agent.py',135,2,0),
 node('detect','Asset detection','logic','Detects email, eDetail or website using rule-based signals, unless the CLI supplies an explicit asset.','briefagent/extractor.py',92,3,0),
 node('forms','Form schema','data','Field definitions, choices, required fields and questions for each asset type. Forms are data classes.','briefagent/forms.py',14,3,1),
 node('rules','RuleExtractor','logic','Default offline extractor. Extracts candidate values with confidence scores; returns structured Extraction objects.','briefagent/extractor.py',105,2,1),
 node('claude','ClaudeExtractor','external','Optional alternative extractor, using Anthropic SDK and a matching interface. Requires API access; not called by default.','briefagent/llm.py',40,0,1),
 node('session','BriefSession','agent','Validates extracted values, routes accepted/confirmation/discarded candidates and tracks missing requirements.','briefagent/agent.py',42,1,2),
 node('human','Human confirmation','human','CLI interactive loop asks confirmation questions before missing required fields. Replies are validated and confirmed values receive 1.0 confidence.','briefagent/agent.py',77,0,2),
 node('result','Markdown / JSON','output','Outputs field values, missing required fields, pending confirmations and completeness. Noninteractive results can be incomplete.','briefagent/agent.py',107,3,2)
 ],edges:[edge('input','cli'),edge('cli','start'),edge('start','detect'),edge('detect','forms'),edge('forms','rules'),edge('cli','claude','--llm',true),edge('rules','session','candidates'),edge('claude','session','optional',true),edge('session','human','ask / reply',true),edge('session','result','render')],flow:['input','cli','start','detect','forms','rules','session','human','result'],notes:[['Routing policy','After validation: confidence ≥ 0.80 is accepted; 0.50–0.79 requires confirmation; below 0.50 is discarded.'],['Human in the loop','The CLI can ask one question at a time; without --interactive it still prints a brief that may be incomplete.'],['Implementation limits','PDF attachment extraction, brand-context lookup and MCP project writeback are roadmap items, not implemented in the reviewed version.']]
},
{
 id:'jatra',name:'Jatra',tag:'Sequential agent orchestration',repo:'Jatra',version:'Package v0.1.0',snapshot:'main · Python source and README',summary:'A deterministic planner delegates the travel-planning decisions to four specialized agents and captures each decision in a trace.',stack:['Python','Local JSON catalogue','Dataclasses','Optional Anthropic SDK'],metrics:[['4','Specialist agents'],['3','Sample cities'],['1','Conditional replan']],nodes:[
 node('request','Travel request','input','Plain-language request passed to the command-line interface.','jatra/cli.py',33,0,0),
 node('cli','CLI','interface','Parses the trip request, trace flag and optional Claude introduction.','jatra/cli.py',33,1,0),
 node('planner','PlannerAgent','agent','Owns the catalogue and calls the four specialists in sequence. Adds season warnings and budget replan logic.','jatra/agents.py',179,2,0),
 node('intent','IntentAgent','logic','Parses free text into a TripRequest: destination, days, party size, month, budget and interests.','jatra/agents.py',89,3,0),
 node('catalogue','Local catalogue','data','Bundled destinations.json with attractions, areas, interests, seasons and estimated cost data. Not live travel data.','jatra/data/destinations.json',null,3,1),
 node('destination','DestinationAgent','logic','Ranks catalogue attractions using the interests in TripRequest.','jatra/agents.py',118,2,1),
 node('itinerary','ItineraryAgent','logic','Builds daily plans, groups attractions by area, limits hours and avoids repeats.','jatra/agents.py',156,1,1),
 node('budget','BudgetAgent','logic','Estimates stay, food, transport and ticket costs and selects a fitting tier, if possible.','jatra/agents.py',127,0,1),
 node('replan','Replan once','logic','On a budget warning with budget specified, removes expensive paid stops and runs budget calculation again.','jatra/agents.py',209,0,2),
 node('plan','TripPlan + trace','output','Returns tier, costs, days, warnings and trace; CLI formats Markdown.','jatra/agents.py',59,2,2),
 node('summary','Claude intro','external','Optional summary of the existing Markdown plan. Prompt constrains it to plan facts, with no extra places or prices.','jatra/cli.py',22,3,2)
 ],edges:[edge('request','cli'),edge('cli','planner'),edge('planner','intent'),edge('intent','destination','TripRequest'),edge('catalogue','destination','places'),edge('destination','itinerary','ranked stops'),edge('itinerary','budget','days / stops'),edge('budget','replan','over budget',true),edge('replan','budget','retry',true),edge('budget','plan','costs'),edge('itinerary','plan'),edge('plan','summary','--llm',true)],flow:['request','cli','planner','intent','destination','itinerary','budget','plan'],notes:[['Deterministic by default','The four specialist agents are Python classes, not independent LLM calls. PlannerAgent is responsible for orchestration.'],['Grounding','Three cities (Jaipur, Goa, Udaipur) are in the local catalogue. Costs are illustrative, not live booking quotes.'],['Roadmap','Live hotel, transport and maps APIs; travel times; broader catalogue.']]
},
{
 id:'eval',name:'AgentEvalLab',tag:'Agent evaluation and feedback',repo:'AgentEvalLab',version:'Package v0.1.0',snapshot:'main · Python source and saved example runs',summary:'Evaluate structured extraction with golden datasets, field metrics, confidence calibration, optional LLM judging and human-reviewed corrections.',stack:['Python','JSONL','Agent adapter','Optional Anthropic SDK'],metrics:[['8','Golden cases (v1)'],['95.8%','BriefAgent v0.1 F1'],['98.6%','BriefAgent v0.2 F1']],nodes:[
 node('gold','Golden cases','data','Versioned JSONL of fictional inputs, expected field values and task labels.','datasets/briefing_golden_v1.jsonl',null,0,0),
 node('cli','Evaluation CLI','interface','Supports run, compare, review and apply-labels. Loads cases and chooses the matching strategy.','agentevallab/cli.py',24,1,0),
 node('adapter','BriefAgentAdapter','agent','Invokes BriefingAgent, converts accepted and confirmation-pending fields to predictions. Requires optional BriefAgent installation.','agentevallab/adapters.py',16,2,0),
 node('recorded','Saved predictions','data','Alternatively loads predetermined JSONL predictions; no live agent run is required.','agentevallab/core.py',57,3,0),
 node('judge','Claude judge','external','Optional match function for free-text fields; other fields retain normalized matching.','agentevallab/judge.py',24,1,1),
 node('score','Field scoring','logic','Compares expected and predicted fields; tracks correct, wrong, missed, hallucinated and correct-absent. Also computes routing accuracy.','agentevallab/core.py',108,2,1),
 node('metrics','Metrics + reports','output','Field/overall precision, recall, F1, hallucination rate and confidence calibration; Markdown and JSON run output.','agentevallab/core.py',131,3,1),
 node('review','Review queue','human','Selects mistakes plus low-confidence correct predictions; a human labels the cases.','agentevallab/core.py',160,2,2),
 node('labels','Audit labels','data','JSONL labels store reviewer and timestamp; agreement() measures reviewer agreement.','agentevallab/review.py',27,1,2),
 node('apply','Update golden set','logic','apply_labels merges qualifying reviewer corrections into new cases; CLI writes a new golden dataset.','agentevallab/review.py',65,0,2),
 node('compare','Compare runs','output','Compares saved run reports and identifies per-field regressions.','agentevallab/report.py',39,3,2)
 ],edges:[edge('gold','cli'),edge('cli','adapter'),edge('adapter','score','predictions'),edge('recorded','score','alternative',true),edge('judge','score','--judge',true),edge('score','metrics'),edge('score','review'),edge('review','labels'),edge('labels','apply'),edge('apply','gold','new version'),edge('metrics','compare')],flow:['gold','cli','adapter','score','metrics','review','labels','apply'],notes:[['Saved example, not a benchmark claim','The repository documents a small, 8-case fictional golden set: BriefAgent F1 grew from 95.8% to 98.6% after two parsing fixes. These are saved-run results, not a fresh run.'],['Optional LLM judge','Used only for selected free-text fields. Dates, numeric values and choices remain normalized matching.'],['Review loop','Human labels can update the golden dataset. Regression comparison is available; CI tests are present, but this atlas has not run them.']]
},
{
 id:'rail',name:'RailScope',tag:'Live railway radar',repo:'divyesh-sonawane-work',version:'Public beta',snapshot:'23 Dec 2026 · source snapshot',summary:'Discover eligible passenger trains across Western Railway and display reported positions with clear freshness, coach order and quota-aware request handling.',stack:['JavaScript','Leaflet','Cloudflare Workers','D1','RailCore API'],metrics:[['48','Discovery hubs'],['663','Station references'],['6','WR divisions']],nodes:[
 node('viewer','Viewer / search','input','Opens the radar or selects a matching train by partial name or number.','projects/RailScope/web/app.js',58,0,0),
 node('map','Map and details','interface','Single-coach markers by train category, status, search and coach formation drawer.','projects/RailScope/web/app.js',40,1,0),
 node('worker','Radar API','logic','Worker validates signed run ids, discovers current regional candidates and serves cached positions.','projects/RailScope/worker/radar.mjs',163,2,0),
 node('budget','Request guard','logic','Shared D1 caps, rate limits and per-run cooldown prevent unbounded upstream requests.','projects/RailScope/worker/radar.mjs',50,2,1),
 node('provider','RailCore API','external','Station boards, one-run live status, and published coach formation. Credential stays server-side.','projects/RailScope/worker/radar.mjs',68,3,1),
 node('cache','Durable D1 cache','data','Board, position and coach records shared across viewers and deployments; expiring data is not shown as fresh.','projects/RailScope/drizzle/0001_radar_cache.sql',1,3,0),
 node('boundary','Zone & freshness','logic','Station-reference membership and age checks; confirmed exits stop polling unless newer board evidence indicates re-entry.','projects/RailScope/worker/radar.mjs',87,2,2),
 node('health','Health dashboard','output','Reports response success, sampled candidate coverage, freshness and local quota.','projects/RailScope/worker/radar.mjs',124,1,2),
 node('tests','Regression tests','data','Synthetic tests cover cache reuse, signed tokens, boundary exit, coach lookup and no extra health calls.','projects/RailScope/tests/radar.test.mjs',1,0,2)
 ],edges:[edge('viewer','map'),edge('map','worker','requests'),edge('worker','cache','cache'),edge('worker','budget'),edge('budget','provider','allowed'),edge('provider','cache','reports'),edge('provider','boundary','status'),edge('boundary','map','display'),edge('cache','health','aggregates'),edge('tests','boundary','checks',true)],flow:['viewer','map','worker','budget','provider','boundary','map'],notes:[['Coverage is a pilot','48 sampled hubs and a 663-station reference; neither exhaustive train coverage nor precise GPS/zone boundary is verified.'],['Quota and freshness','Five-minute viewer-triggered refresh is a target; current caps are 1,000 requests per rolling day and 30,000 per rolling month. No API keys, live records or passenger details are published.'],['Coach order','One on-demand cached provider lookup per train; published formation is not verified live platform placement.']]
}
];
const kinds={input:['Input','#7da7ff','IN'],interface:['Interface','#91a7c9','CLI'],agent:['Orchestrator / agent','#6ae7c5','AI'],logic:['Logic','#b3a7ff','FN'],data:['Data','#e8b478','DB'],human:['Human review','#f290ab','H'],external:['External API','#f3cb73','API'],output:['Output','#8ce3af','OUT']};

const reviewedRevisions = {"Indian-Train-Simulator":"62502c38b410863d3eb840144413e89636fe1c7d","divyesh-sonawane-work":"11a114a5427f1da4dbbcdd3057e43f328b79b2d2","BriefAgent":"2784ec2fda56ed5ed1eaa783a4c66ff1c25ef444","Jatra":"8941859cc991e664de9d8ffc76e0cc5e87bafbd5","AgentEvalLab":"f15836cbd6b954de0264daf92480aeafe8ad0012"};

const productMaps=[
  {
    "id": "trainmap",
    "name": "TrainMap India",
    "tag": "Rail discovery",
    "version": "Public beta",
    "summary": "How do you tell a passenger where a train is when the last report is already several minutes old? Follow the map from a train search to a labelled position.",
    "repo": "",
    "caseUrl": "https://github.com/divyeshsonawane18-commits/divyesh-sonawane-work/blob/main/projects/TrainMapIndia/README.md",
    "site": "https://trainmapindia.com/",
    "snapshot": "A report places a train at a station at 10:05. At 10:12 that observation is seven minutes old. Any later position inferred along the route is an estimate.",
    "stack": [
      "Map interface",
      "Railway data",
      "Guest access"
    ],
    "metrics": [
      [
        "2",
        "Position types"
      ],
      [
        "1",
        "Map view"
      ],
      [
        "0",
        "Logins to browse"
      ]
    ],
    "nodes": [
      {
        "id": "search",
        "title": "Train search",
        "kind": "input",
        "desc": "A traveller searches for a train or browses the map as a guest.",
        "file": "Train search",
        "x": 0,
        "y": 0,
        "doc": "https://github.com/divyeshsonawane18-commits/divyesh-sonawane-work/blob/main/projects/TrainMapIndia/README.md#train-search"
      },
      {
        "id": "run",
        "title": "Train selection",
        "kind": "interface",
        "desc": "Select a service to inspect. A train number alone can refer to departures on different days.",
        "file": "Train selection",
        "x": 1,
        "y": 0,
        "doc": "https://github.com/divyeshsonawane18-commits/divyesh-sonawane-work/blob/main/projects/TrainMapIndia/README.md#train-selection"
      },
      {
        "id": "report",
        "title": "Status report",
        "kind": "data",
        "desc": "The available railway report gives the map a place and a time to work from. Reports may be delayed or missing.",
        "file": "Status report",
        "x": 2,
        "y": 0,
        "doc": "https://github.com/divyeshsonawane18-commits/divyesh-sonawane-work/blob/main/projects/TrainMapIndia/README.md#status-report"
      },
      {
        "id": "display",
        "title": "Map and details",
        "kind": "output",
        "desc": "The passenger can inspect the marker and its position type before deciding how much to rely on it.",
        "file": "Map and details",
        "x": 0,
        "y": 1,
        "doc": "https://github.com/divyeshsonawane18-commits/divyesh-sonawane-work/blob/main/projects/TrainMapIndia/README.md#map-and-details"
      },
      {
        "id": "position",
        "title": "Position label",
        "kind": "logic",
        "desc": "A reported location describes a past observation. An estimate describes where the service may be between observations. Neither is a continuous GPS fix.",
        "file": "Position label",
        "x": 1,
        "y": 1,
        "doc": "https://github.com/divyeshsonawane18-commits/divyesh-sonawane-work/blob/main/projects/TrainMapIndia/README.md#position-label"
      },
      {
        "id": "age",
        "title": "Report age",
        "kind": "logic",
        "desc": "Compare the report time with the viewing time. A screen refresh does not make an old observation new.",
        "file": "Report age",
        "x": 2,
        "y": 1,
        "doc": "https://github.com/divyeshsonawane18-commits/divyesh-sonawane-work/blob/main/projects/TrainMapIndia/README.md#report-age"
      },
      {
        "id": "saved",
        "title": "Saved trains",
        "kind": "data",
        "desc": "Saving a train is a separate, signed-in action. Guests can keep browsing without an account.",
        "file": "Saved trains",
        "x": 0,
        "y": 2,
        "doc": "https://github.com/divyeshsonawane18-commits/divyesh-sonawane-work/blob/main/projects/TrainMapIndia/README.md#saved-trains"
      }
    ],
    "edges": [
      {
        "from": "search",
        "to": "run",
        "label": "",
        "optional": false
      },
      {
        "from": "run",
        "to": "report",
        "label": "",
        "optional": false
      },
      {
        "from": "report",
        "to": "age",
        "label": "",
        "optional": false
      },
      {
        "from": "age",
        "to": "position",
        "label": "",
        "optional": false
      },
      {
        "from": "position",
        "to": "display",
        "label": "",
        "optional": false
      },
      {
        "from": "display",
        "to": "saved",
        "label": "Save",
        "optional": true
      }
    ],
    "flow": [
      "search",
      "run",
      "report",
      "age",
      "position",
      "display"
    ],
    "notes": [
      [
        "Example journey",
        "A report places a train at a station at 10:05. At 10:12 that observation is seven minutes old. Any later position inferred along the route is an estimate."
      ],
      [
        "What I prioritised",
        "I kept exploration open to guests and separated saving from browsing. That lets a passenger check one train without creating an account."
      ],
      [
        "From RailScope to TrainMap",
        "RailScope documents the earlier radar implementation. This map follows the passenger experience in TrainMap India. Coverage varies by service."
      ]
    ]
  },
  {
    "id": "funlearn",
    "name": "FunLearn with Tara",
    "tag": "Interactive learning",
    "version": "Private beta",
    "summary": "What makes two fractions equivalent? Follow a Class 6 learner as they change the number of equal parts, compare the shaded area and try again.",
    "repo": "",
    "caseUrl": "https://github.com/divyeshsonawane18-commits/divyesh-sonawane-work/blob/main/projects/FunLearnWithTara/README.md",
    "site": null,
    "snapshot": "Shade two of four equal parts. Split each part in two. Count the shaded parts again. The same area now covers four of eight parts.",
    "stack": [
      "Class 6",
      "Visual maths",
      "Interactive lessons"
    ],
    "metrics": [
      [
        "3",
        "Subjects in review"
      ],
      [
        "8",
        "Concept drafts"
      ],
      [
        "1",
        "Worked example"
      ]
    ],
    "nodes": [
      {
        "id": "challenge",
        "title": "Fraction challenge",
        "kind": "input",
        "desc": "A learner starts with two shaded parts out of four. The challenge is to show the same amount using a different number of equal parts.",
        "file": "Fraction challenge",
        "x": 0,
        "y": 0,
        "doc": "https://github.com/divyeshsonawane18-commits/divyesh-sonawane-work/blob/main/projects/FunLearnWithTara/README.md#fraction-challenge"
      },
      {
        "id": "controls",
        "title": "Fraction controls",
        "kind": "interface",
        "desc": "Change the denominator to repartition the whole. Adjust the numerator to choose how many parts are shaded.",
        "file": "Fraction controls",
        "x": 1,
        "y": 0,
        "doc": "https://github.com/divyeshsonawane18-commits/divyesh-sonawane-work/blob/main/projects/FunLearnWithTara/README.md#fraction-controls"
      },
      {
        "id": "limits",
        "title": "Value bounds",
        "kind": "logic",
        "desc": "Keep the number of shaded parts between zero and the total. The denominator ranges from 2 to 12 in this activity.",
        "file": "Value bounds",
        "x": 2,
        "y": 0,
        "doc": "https://github.com/divyeshsonawane18-commits/divyesh-sonawane-work/blob/main/projects/FunLearnWithTara/README.md#value-bounds"
      },
      {
        "id": "retry",
        "title": "Try another ratio",
        "kind": "human",
        "desc": "Try three sixths or five tenths. Explain what stays the same as the number of pieces changes.",
        "file": "Try another ratio",
        "x": 0,
        "y": 1,
        "doc": "https://github.com/divyeshsonawane18-commits/divyesh-sonawane-work/blob/main/projects/FunLearnWithTara/README.md#try-another-ratio"
      },
      {
        "id": "compare",
        "title": "Compare areas",
        "kind": "logic",
        "desc": "Compare the shaded share against one half. Four eighths cover the same share as two quarters, even though there are twice as many pieces.",
        "file": "Compare areas",
        "x": 1,
        "y": 1,
        "doc": "https://github.com/divyeshsonawane18-commits/divyesh-sonawane-work/blob/main/projects/FunLearnWithTara/README.md#compare-areas"
      },
      {
        "id": "visual",
        "title": "Shaded model",
        "kind": "output",
        "desc": "Show the selected share visually. For two eighths, the shaded area is now a quarter of the whole.",
        "file": "Shaded model",
        "x": 2,
        "y": 1,
        "doc": "https://github.com/divyeshsonawane18-commits/divyesh-sonawane-work/blob/main/projects/FunLearnWithTara/README.md#shaded-model"
      }
    ],
    "edges": [
      {
        "from": "challenge",
        "to": "controls",
        "label": "",
        "optional": false
      },
      {
        "from": "controls",
        "to": "limits",
        "label": "",
        "optional": false
      },
      {
        "from": "limits",
        "to": "visual",
        "label": "",
        "optional": false
      },
      {
        "from": "visual",
        "to": "compare",
        "label": "",
        "optional": false
      },
      {
        "from": "compare",
        "to": "retry",
        "label": "",
        "optional": false
      },
      {
        "from": "retry",
        "to": "challenge",
        "label": "Repeat",
        "optional": true
      }
    ],
    "flow": [
      "challenge",
      "controls",
      "limits",
      "visual",
      "compare",
      "retry"
    ],
    "notes": [
      [
        "Try it on paper",
        "Shade two of four equal parts. Split each part in two. Count the shaded parts again. The same area now covers four of eight parts."
      ],
      [
        "What I wanted to test",
        "Can a learner explain why the numerator and denominator must change together? Moving a control is only the first step."
      ],
      [
        "Review scope",
        "The private beta contains selected activities in maths, science and social science. The public walkthrough illustrates one lesson. It contains no learner records or sign-in links."
      ]
    ]
  }
];
const simulatorMap={
 id:'simulator', name:'Indian Train Simulator', tag:'Mumbai local in 3D', repo:'Indian-Train-Simulator',
 version:'RailPilot India · Beta 10', reviewed:'25 Dec 2026',
 demo:'https://railpilot-surat-beta.honedgame128.chatgpt.site/?drive=local',
 summary:'Why does the Virar local stay still when you release the brake? Follow a departure from Mumbai Central and see how a 10% power request turns into motion.',
 snapshot:'Try it in the cab. Finish boarding, close the doors and release the brake. The speed stays at zero. Tap Power + once and watch the speedometer rise.',
 traceLabel:'Trace a Mumbai Central departure',
 stack:['JavaScript','Three.js','WebGL 2','Canvas'],
 metrics:[['25','Local stations'],['56 km','Mumbai Central to Virar'],['16','Test files']],
 nodes:[
  node('prep','Raise pantograph','input','Raise the roof collector, wait two seconds for contact and close the main breaker. Until then, the cab rejects power commands.','dist/power-prep.js',7,0,0),
  node('doors','Board passengers','logic','Open the platform doors. Passengers board and alight while the train waits. The doors can only close after the boarding timer finishes.','dist/station-ops.js',32,1,0),
  node('release','Release brake','input','With the doors shut, Release brake clears the hold and sets power to zero. A second tap still leaves the train on the platform.','dist/app.js',205,2,0),
  node('power','Apply power','input','Power + requests the first 10% of traction. The game checks the breaker, doors and brake again before passing the command to the train.','dist/beta.js',227,2,1),
  node('motion','Train motion','logic','Each step blends the requested effort with resistance, grip and speed limits. The engine updates acceleration first, then speed and distance.','dist/local.js',102,1,1),
  node('render','Render view','output','The chosen camera reads the new train position. The game draws the scene in WebGL and can fall back to Canvas if rendering fails.','dist/app.js',473,0,1),
  node('hud','Cab display','output','Once the train moves, the starting controls fold away. The compact display shows speed, the current limit and the driver’s power or brake setting.','dist/drive-hud.js',21,0,2),
  node('route','Route limits','data','The local route includes 25 stations and changing speed limits. The model anticipates lower limits at junctions and near the creek crossings.','dist/local.js',9,1,2),
  node('checks','Control tests','data','A test replays boarding, repeated brake release and the first power command. It checks that the train waits for the driver and then responds to 10% power.','tests/manual-controls.test.cjs',80,2,2)
 ],
 edges:[edge('prep','doors'),edge('doors','release'),edge('release','power'),edge('power','motion'),edge('motion','render'),edge('render','hud'),edge('route','motion'),edge('checks','power','tests',true)],
 flow:['prep','doors','release','power','motion','render','hud'],
 notes:[
  ['A separate decision to move','The driver can release the brake and wait for a clear platform. Even driving assistance waits for the first power input.'],
  ['Why rain changes the drive','In rain the simulated wheels have less grip. The same power setting produces gentler acceleration, and the driver needs more room to stop.'],
  ['Try another view','Switch from the cab to a passenger seat or the station platform. Each camera follows the same train. The station order follows the Western Line, with track geometry and signals simplified for play.']
 ]
};
projects.splice(1,0,simulatorMap,...productMaps);
productMaps.forEach((m,i)=>projects[0].nodes.push(node(m.id,m.name,'interface',m.summary,'Product walkthrough',null,i*2,3,{doc:m.caseUrl,action:m.id})));

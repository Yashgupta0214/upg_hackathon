-- Seed static approved Do's & Don'ts preparedness guidance for core SafeSOS hazards.
-- Uses ON CONFLICT DO NOTHING so existing/admin-edited records are preserved.
INSERT INTO guidance_articles (
  id, hazard_type, phase, language, title, body_md, source_name, source_url, reviewed_at, version, status
) VALUES
(
  'a0000000-0000-4000-8000-000000000001',
  'fire',
  'during',
  'en-IN',
  'Fire emergency — immediate safety steps',
  'Leave the building immediately using the nearest safe exit and stairs; never use elevators. If there is smoke, stay low near the floor and cover your nose and mouth with a damp cloth if available. Before opening a closed door, feel it with the back of your hand—if hot, use another exit or seal gaps with wet cloth and wait by a window. Close doors behind you to slow the fire. Once outside at a safe distance, call 112 (national emergency) or 101 (fire service). Do not re-enter until fire authorities confirm it is safe.',
  'NDMA & India Emergency Services (static preparedness guidance)',
  'https://ndma.gov.in/Natural-Hazards/Fire',
  now(),
  1,
  'approved'
),
(
  'a0000000-0000-4000-8000-000000000002',
  'heatwave',
  'during',
  'en-IN',
  'Heatwave and extreme heat — Do''s and Don''ts',
  'Drink plenty of clean water, ORS, or homemade fluids regularly even if you do not feel thirsty. Avoid stepping outdoors during peak heat (usually 12:00 pm–3:00 pm). Wear lightweight, light-coloured, loose cotton clothing and cover your head with a hat, cap, or umbrella when outside. Keep living spaces cool with curtains or shutters during the day, and check on older adults, children, pregnant people, and outdoor workers. Never leave children or pets in parked vehicles. Seek urgent medical help or call 112 for dizziness, confusion, vomiting, hot dry skin, or fainting (possible heatstroke).',
  'NDMA Heatwave Guidelines (static preparedness guidance)',
  'https://ndma.gov.in/Natural-Hazards/Heat-Wave',
  now(),
  1,
  'approved'
),
(
  'a0000000-0000-4000-8000-000000000003',
  'flood',
  'during',
  'en-IN',
  'Flash flood and heavy rain — Do''s and Don''ts',
  'Move to higher ground immediately if water rises near your home or street. Do not walk, wade, or drive through moving or deep floodwater—even shallow fast-moving water can knock you down or stall vehicles. Stay away from downed power lines, electric poles, drains, and flooded basements; turn off main electricity only if it is safe to do so. Drink boiled or safely treated water and keep phones, torches, and essential documents in waterproof bags. Follow official evacuation orders and call 112 if trapped or in immediate danger.',
  'NDMA Flood Guidelines (static preparedness guidance)',
  'https://ndma.gov.in/Natural-Hazards/Floods',
  now(),
  1,
  'approved'
),
(
  'a0000000-0000-4000-8000-000000000004',
  'air_quality',
  'during',
  'en-IN',
  'Severe air pollution and poor AQI — precautions',
  'Stay indoors as much as possible with doors and windows closed when outdoor air quality is very poor or severe. Avoid strenuous outdoor exercise and morning/late-evening walks during pollution spikes. If you must go outdoors, wear a properly fitted N95 or equivalent particulate mask. Use indoor air purifiers if available and avoid burning waste, candles, or incense inside. Children, older adults, and people with asthma, heart, or lung conditions should keep prescribed medications handy and seek medical advice if breathing worsens.',
  'CPCB Air Quality Guidance (static preparedness guidance)',
  'https://cpcb.nic.in',
  now(),
  1,
  'approved'
),
(
  'a0000000-0000-4000-8000-000000000005',
  'water_shortage',
  'everyday',
  'en-IN',
  'Drought and water scarcity — practical safety steps',
  'Prioritize safe water for drinking, cooking, ORS, and basic hand hygiene. Store drinking water in clean, covered containers and avoid dipping hands directly into storage vessels. If the water source is uncertain, boil or properly disinfect it before drinking. Reduce non-essential use, fix leaks, and follow official municipal tanker or supply schedules rather than unverified forwards. Watch for heat-related illness during dry spells and contact local civic helplines for urgent shortages.',
  'NDMA Drought Preparedness (static preparedness guidance)',
  'https://ndma.gov.in/Natural-Hazards/Drought',
  now(),
  1,
  'approved'
),
(
  'a0000000-0000-4000-8000-000000000006',
  'weather',
  'during',
  'en-IN',
  'Thunderstorm, lightning, and erratic weather — safety steps',
  'Go indoors to a sturdy building during lightning or strong gusts and stay away from windows, doors, and concrete walls touching plumbing. Avoid open fields, hilltops, tall isolated trees, metal poles, and open bodies of water. Unplug sensitive electrical appliances and avoid corded phones during lightning. Wait at least 30 minutes after the last thunder before going back outside. Check official IMD forecasts and local alerts before travel.',
  'IMD & NDMA Lightning Guidance (static preparedness guidance)',
  'https://mausam.imd.gov.in',
  now(),
  1,
  'approved'
),
(
  'a0000000-0000-4000-8000-000000000007',
  'public_safety',
  'during',
  'en-IN',
  'Protests, crowds, road closures, and disturbances — safety steps',
  'Avoid congested intersections, active road closures, and areas with sudden crowding or disturbances; choose verified alternate routes. Follow instructions from local police and traffic authorities calmly and keep emergency exits or clear lanes in mind. Do not spread unverified rumours or confront agitated groups—rely on official police, district, or municipal advisories. Carry basic water and keep a charged phone with location sharing with a trusted contact. If you feel immediately unsafe or witness violence, leave the area calmly and call 112.',
  'SafeSOS static public-safety guidance',
  'https://ndma.gov.in',
  now(),
  1,
  'approved'
)
ON CONFLICT (hazard_type, phase, language, version) DO NOTHING;

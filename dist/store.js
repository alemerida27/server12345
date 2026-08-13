import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import path from 'path';
// In-memory data layer with JSON persistence so the app survives restarts.
// Swap this module for a PostGIS-backed implementation (see db/schema.sql) in prod.
// Haversine here mirrors the client; PostGIS would use ST_DWithin for efficiency.
const R = 6371000;
function haversine(a, b) {
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 +
        Math.sin(dLng / 2) ** 2 * Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat));
    return 2 * R * Math.asin(Math.sqrt(h));
}
export const sites = [
    {
        id: 'san-felipe',
        name: 'Castillo de San Felipe',
        category: 'Fortaleza',
        location: { lat: 10.4239, lng: -75.4983 },
        radius: 35,
        beaconId: 'culturago-san-felipe',
        story: 'El Castillo de San Felipe de Barajas es la fortaleza más grande construida por los españoles en las Américas. Terminado en 1657, protegió a Cartagena de los ataques piratas y es símbolo de la resistencia caribeña.',
        xp: 50,
    },
    {
        id: 'santo-domingo',
        name: 'Plaza de Santo Domingo',
        category: 'Plaza',
        location: { lat: 10.4223, lng: -75.5466 },
        radius: 30,
        beaconId: 'culturago-santo-domingo',
        story: 'Corazón de la ciudad amurallada, la Plaza de Santo Domingo alberga la famosa escultura "La Gorda" de Botero y ha sido punto de encuentro cultural por siglos.',
        xp: 30,
    },
    {
        id: 'torre-reloj',
        name: 'Torre del Reloj',
        category: 'Monumento',
        location: { lat: 10.4241, lng: -75.5536 },
        radius: 30,
        beaconId: 'culturago-torre-reloj',
        story: 'La Torre del Reloj es la entrada principal a la ciudad amurallada y antiguo reloj regidor. Testigo del comercio y la vida cotidiana cartagenera.',
        xp: 30,
    },
    {
        id: 'getsemani',
        name: 'Feria de Fritos (Getsemaní)',
        category: 'Evento',
        location: { lat: 10.4146, lng: -75.5486 },
        radius: 40,
        beaconId: 'culturago-getsemani',
        story: 'Getsemaní es el barrio bohemio donde nació la Feria de Fritos. Aquí puedes "recolectar" empanadas, dedos de queso y carimañolas mientras haces networking con los locales.',
        xp: 40,
    },
    {
        id: 'murales-getsemani',
        name: 'Murales de Getsemaní',
        category: 'Arte',
        location: { lat: 10.4155, lng: -75.5431 },
        radius: 30,
        story: 'Las calles de Getsemaní son un museo al aire libre: murales coloridos narran la historia afrodescendiente y bohemia del barrio.',
        xp: 25,
    },
    {
        id: 'san-pedro-claver',
        name: 'Iglesia San Pedro Claver',
        category: 'Religioso',
        location: { lat: 10.4259, lng: -75.5513 },
        radius: 25,
        story: 'Templo dedicado a San Pedro Claver, "el apóstol de los esclavos", primer santo americano. Su casa-museo conserva la memoria de la defensa de los derechos humanos en Cartagena.',
        xp: 30,
    },
    {
        id: 'museo-oro-zenu',
        name: 'Museo del Oro Zenú',
        category: 'Museo',
        location: { lat: 10.4294, lng: -75.5461 },
        radius: 30,
        story: 'La cultura Zenú, del Sinú y el Caribe colombiano, exhibe piezas de orfebrería precolombina únicas: narigueras, pectorales y vasijas de oro.',
        xp: 35,
    },
    {
        id: 'plaza-trinidad',
        name: 'Plaza de la Trinidad (Getsemaní)',
        category: 'Plaza',
        location: { lat: 10.4143, lng: -75.5447 },
        radius: 30,
        story: 'Corazón festivo de Getsemaní: cada martes y domingo la plaza vibra con música en vivo y baile callejero.',
        xp: 20,
    },
    {
        id: 'bazurto',
        name: 'Mercado de Bazurto',
        category: 'Mercado',
        location: { lat: 10.4038, lng: -75.5402 },
        radius: 35,
        story: 'El mercado popular más auténtico de Cartagena: frutas tropicales, hierbas, y la cocha de burros y frutas del sur de Bolívar.',
        xp: 25,
    },
    {
        id: 'cerro-popa',
        name: 'Cerro de La Popa',
        category: 'Fortaleza',
        location: { lat: 10.4318, lng: -75.5455 },
        radius: 35,
        story: 'Mirador natural con el convento de La Popa (siglo XVII) y la mejor vista panorámica de la ciudad amurallada.',
        xp: 30,
    },
    {
        id: 'hackathon-campus',
        name: 'Parque Tecnológico - Hackathon',
        category: 'Educación',
        location: { lat: 10.3922, lng: -75.4818 },
        radius: 50,
        beaconId: 'culturago-hackathon',
        story: 'Sede del hackathon cultural. Acércate para participar en la misión "Recolecta los cafés" mientras haces networking.',
        xp: 20,
    },
];
export const missions = [
    {
        id: 'cafe-hackathon',
        name: 'Café del hackathon',
        description: 'Toma 3 fotos de tazas de café durante el hackathon. Al completar, reclama una taza de café 3D como trofeo.',
        type: 'collect',
        location: { lat: 10.3922, lng: -75.4818 },
        radius: 50,
        beaconId: 'culturago-hackathon',
        target: 3,
        requestedObject: 'taza de café',
        rewardArModel: 'cup',
        collectibleTag: 'cafe',
        xpReward: 80,
    },
    {
        id: 'fritos-getsemani',
        name: 'Feria de los fritos',
        description: 'Toma 3 fotos de fritos típicos de Getsemaní. Al completar, reclama una empanada 3D como trofeo.',
        type: 'collect',
        location: { lat: 10.4146, lng: -75.5486 },
        radius: 40,
        beaconId: 'culturago-getsemani',
        target: 3,
        requestedObject: 'frito',
        rewardArModel: 'empanada',
        collectibleTag: 'frito',
        xpReward: 60,
    },
];
const DATA_DIR = path.resolve('data');
try {
    mkdirSync(DATA_DIR, { recursive: true });
}
catch { }
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const CONNECTIONS_FILE = path.join(DATA_DIR, 'connections.json');
const USER_MISSIONS_FILE = path.join(DATA_DIR, 'userMissions.json');
function loadJson(file, fallback) {
    try {
        if (!existsSync(file))
            return fallback;
        return JSON.parse(readFileSync(file, 'utf-8'));
    }
    catch {
        return fallback;
    }
}
function saveJson(file, data) {
    try {
        writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
    }
    catch (e) {
        console.warn('[store] failed to save', file, e.message);
    }
}
const rawUsers = loadJson(USERS_FILE, {});
const rawConnections = loadJson(CONNECTIONS_FILE, {});
const rawUserMissions = loadJson(USER_MISSIONS_FILE, {});
export const users = new Map(Object.entries(rawUsers));
const connections = new Map(Object.entries(rawConnections));
export const userMissions = new Map(Object.entries(rawUserMissions).map(([uid, missions]) => [uid, new Map(Object.entries(missions))]));
function persistUsers() {
    saveJson(USERS_FILE, Object.fromEntries(users));
}
function persistConnections() {
    saveJson(CONNECTIONS_FILE, Object.fromEntries(connections));
}
function persistUserMissions() {
    const out = {};
    for (const [uid, m] of userMissions)
        out[uid] = Object.fromEntries(m);
    saveJson(USER_MISSIONS_FILE, out);
}
// Seed default demo personas if empty so single-user testing has mystery persons nearby
const DEFAULT_DEMO_USERS = [
    {
        id: 'demo-sofia',
        name: 'Sofía Martínez',
        avatar: '🎨',
        bio: 'Historiadora y apasionada del arte colonial.',
        work: 'Guía Cultural Cartagena',
        interests: 'Historia colonial, arquitectura, café',
        qrToken: 'culturago-sofia',
        xp: 420,
        title: 'Aventurero',
        unlockedSites: 6,
    },
    {
        id: 'demo-carlos',
        name: 'Carlos Vega',
        avatar: '📸',
        bio: 'Fotógrafo capturando la magia del Caribe.',
        work: 'Creador Visual',
        interests: 'Fotografía urbana, fritos, música en vivo',
        qrToken: 'culturago-carlos',
        xp: 580,
        title: 'Aventurero',
        unlockedSites: 8,
    },
    {
        id: 'demo-mateo',
        name: 'Mateo Gómez',
        avatar: '🎒',
        bio: 'Viajero y participante del Hackathon Cultural.',
        work: 'Desarrollador',
        interests: 'Tecnología, IA, cultura urbana',
        qrToken: 'culturago-mateo',
        xp: 190,
        title: 'Novato',
        unlockedSites: 2,
    },
];
for (const du of DEFAULT_DEMO_USERS) {
    if (!users.has(du.id)) {
        users.set(du.id, du);
    }
}
const DEMO_PERSONS_LOCATIONS = [
    { id: 'demo-sofia', coords: { lat: 10.4225, lng: -75.5468 } }, // Near Plaza Santo Domingo
    { id: 'demo-carlos', coords: { lat: 10.4243, lng: -75.5534 } }, // Near Torre del Reloj
    { id: 'demo-mateo', coords: { lat: 10.4148, lng: -75.5484 } }, // Near Feria de Fritos
];
// ephemeral presence: userId -> {coords, updatedAt}
export const presence = new Map();
const PRESENCE_TTL_MS = 60_000;
function titleFor(unlocked) {
    if (unlocked >= 10)
        return 'Leyenda Cultural';
    if (unlocked >= 5)
        return 'Aventurero';
    if (unlocked >= 1)
        return 'Explorador';
    return 'Novato';
}
export const db = {
    listSites: () => sites,
    listMissions: () => missions,
    userCount: () => users.size,
    upsertUser: (u) => {
        users.set(u.id, u);
        persistUsers();
        return u;
    },
    getUserByToken: (token) => [...users.values()].find((u) => u.qrToken === token),
    unlock: (userId, siteId) => {
        const user = users.get(userId);
        if (!user)
            throw new Error('user not found');
        const site = sites.find((s) => s.id === siteId);
        if (!site)
            throw new Error('site not found');
        user.xp += site.xp;
        user.unlockedSites += 1;
        user.title = titleFor(user.unlockedSites);
        persistUsers();
        return { xp: user.xp, title: user.title };
    },
    collect: (userId, missionId, collectibleId) => {
        const user = users.get(userId);
        if (!user)
            throw new Error('user not found');
        const m = missions.find((x) => x.id === missionId);
        if (!m)
            throw new Error('mission not found');
        user.xp += Math.round(m.xpReward / m.target);
        user.title = titleFor(user.unlockedSites);
        persistUsers();
        return { xp: user.xp, title: user.title };
    },
    recordPhoto: (userId, missionId) => {
        const user = users.get(userId);
        if (!user)
            throw new Error('user not found');
        const m = missions.find((x) => x.id === missionId);
        if (!m)
            throw new Error('mission not found');
        let perMission = userMissions.get(userId);
        if (!perMission) {
            perMission = new Map();
            userMissions.set(userId, perMission);
        }
        let state = perMission.get(missionId);
        if (!state) {
            state = { progress: 0, claimed: false };
            perMission.set(missionId, state);
        }
        if (state.claimed || state.progress >= m.target) {
            return { progress: state.progress, completed: true, claimed: state.claimed, xp: user.xp };
        }
        state.progress += 1;
        const completed = state.progress >= m.target;
        user.xp += Math.round(m.xpReward / m.target);
        user.title = titleFor(user.unlockedSites);
        persistUsers();
        persistUserMissions();
        return { progress: state.progress, completed, claimed: false, xp: user.xp, title: user.title };
    },
    claimMission: (userId, missionId) => {
        const user = users.get(userId);
        if (!user)
            throw new Error('user not found');
        const m = missions.find((x) => x.id === missionId);
        if (!m)
            throw new Error('mission not found');
        let perMission = userMissions.get(userId);
        if (!perMission) {
            perMission = new Map();
            userMissions.set(userId, perMission);
        }
        let state = perMission.get(missionId);
        if (!state) {
            state = { progress: 0, claimed: false };
            perMission.set(missionId, state);
        }
        if (state.claimed)
            return { rewardArModel: m.rewardArModel, alreadyClaimed: true };
        if (state.progress < m.target)
            throw new Error('mission not completed');
        state.claimed = true;
        user.xp += m.xpReward;
        user.title = titleFor(user.unlockedSites);
        persistUsers();
        persistUserMissions();
        return { rewardArModel: m.rewardArModel, alreadyClaimed: false, xp: user.xp };
    },
    getMissionProgress: (userId, missionId) => {
        const perMission = userMissions.get(userId);
        return perMission?.get(missionId) ?? { progress: 0, claimed: false };
    },
    updatePresence: (user, coords) => {
        presence.set(user.id, { coords, updatedAt: Date.now(), user });
    },
    nearbyPersons: (lat, lng, radius = 70, selfId) => {
        const out = [];
        const now = Date.now();
        const foundIds = new Set();
        // Check real connected users
        for (const [id, p] of presence) {
            if (id === selfId)
                continue;
            if (now - p.updatedAt > PRESENCE_TTL_MS)
                continue;
            const d = haversine({ lat, lng }, p.coords);
            if (d <= radius) {
                out.push({ id, coords: p.coords, distance: Math.round(d), beaconId: 'person:' + id });
                foundIds.add(id);
            }
        }
        // Check demo personas
        for (const demo of DEMO_PERSONS_LOCATIONS) {
            if (demo.id === selfId || foundIds.has(demo.id))
                continue;
            const d = haversine({ lat, lng }, demo.coords);
            if (d <= radius) {
                out.push({ id: demo.id, coords: demo.coords, distance: Math.round(d), beaconId: 'person:' + demo.id });
            }
        }
        return out;
    },
    addConnection: (c) => {
        connections.set(c.id, c);
        persistConnections();
        return c;
    },
    ranking: () => [...users.values()]
        .map((u) => ({
        id: u.id,
        name: u.name,
        avatar: u.avatar,
        xp: u.xp,
        title: u.title,
        unlockedSites: u.unlockedSites,
    }))
        .sort((a, b) => b.xp - a.xp),
};

import { lazy } from "react";
import ChoosePokemon from "../views/initial/ChoosePokemon"
import Map from "../views/Map";
import WildCombat from "../views/WildCombat";
import HealPokemons from "../views/healPokemons/HealPokemons";
import TeamView from "../views/team/TeamView";
import Login from "../views/Login";
import Logout from "../components/Logout";
import Stadium from "../views/stadium/StadiumComponent";
import TrainerCombat from "../views/TrainerCombat";
import RivalCombat from "../views/RivalCombat";
import VillainCombat from "../views/VillainCombat";
import LegendaryCombat from "../views/LegendaryCombat";
import FinaleCombat from "../views/FinaleCombat";
import ExploreView from "../views/game/ExploreView";
import GymsView from "../views/GymsView";
// El panel de administración solo lo usan los admins: se descarga aparte al entrar
const AdminView = lazy(() => import("../views/admin/Admin"));
import Pokedex from "../components/pokedex/Pokedex";
import Zones from "../components/zone/Zones";
import Shop from "../views/game/Shop";
import Bag from "../views/game/Bag";
import Badges from "../views/game/Badges";
import Leaderboard from "../views/game/Leaderboard";
import { LeagueView, TowerView } from "../views/game/ChallengeView";
import Trades from "../views/game/Trades";
import Daycare from "../views/game/Daycare";
import Market from "../views/game/Market";
import Wardrobe from "../views/game/Wardrobe";
import MissionsView from "../views/game/MissionsView";
import Journal from "../views/game/Journal";
import FishingView from "../views/game/FishingView";
import Album from "../views/game/Album";

const gameStates = {
    "choose": {
        component: ChoosePokemon
    },
    "map" : {
        component: Map
    },
    "wild":{
        component: WildCombat
    },
    "trainer":{
        component: TrainerCombat
    },
    "rival": {
        component: RivalCombat
    },
    "villain": {
        component: VillainCombat
    },
    "legendary": {
        component: LegendaryCombat
    },
    "finale": {
        component: FinaleCombat
    },
    "explore": {
        component: ExploreView
    },
    "gym":{
        component: GymsView
    },
    "heal": {
        component: HealPokemons
    },
    "list": {
        component: TeamView
    },
    "login": {
        component: Login
    },
    "logout": {
        component: Logout
    },
    "stadium": {
        component: Stadium
    },
    "admin": {
        component: AdminView
    },
    "pokedex": {
        component: Pokedex
    },
    "zone": {
        component: Zones
    },
    "shop": {
        component: Shop
    },
    "bag": {
        component: Bag
    },
    "badges": {
        component: Badges
    },
    "leaderboard": {
        component: Leaderboard
    },
    "league": {
        component: LeagueView
    },
    "tower": {
        component: TowerView
    },
    "trades": {
        component: Trades
    },
    "daycare": {
        component: Daycare
    },
    "market": {
        component: Market
    },
    "wardrobe": {
        component: Wardrobe
    },
    "missions": {
        component: MissionsView
    },
    "journal": {
        component: Journal
    },
    "fishing": {
        component: FishingView
    },
    "album": {
        component: Album
    }
}

export default gameStates;
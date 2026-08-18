import {
  Egg, Flag, Bike, GraduationCap, PartyPopper, Church, Star,
  AlertTriangle, Sun, Snowflake, Gift, Heart, Sparkles, Flame,
  CalendarDays, Music, Trophy, Umbrella, TreePine, Cake,
  Activity, Apple, ArrowUp, ArrowDown, Award, Baby, Ban, BarChart,
  Bell, BookOpen, Bookmark, Briefcase, Brush, Bus, Camera, Car, Carrot,
  Check, CheckCircle, Clock, Cloud, CloudRain, CloudSnow, CloudSun,
  Clover, Coffee, Coins, Compass, Crown, Diamond, Disc, Dog, Droplet,
  Drum, Eye, Feather, FileText, Film, Fish, Flashlight, Flower, Footprints,
  Frown, Gamepad, Gauge, Gem, Ghost, Globe, Goal, Grape, Guitar,
  Hammer, Hand, Headphones, Hexagon, Home, Hourglass, IceCream, Image,
  Key, Lamp, Laptop, Leaf, Lightbulb, Link, Lock, Magnet, Mail, MapPin,
  Medal, Megaphone, MessageCircle, Mic, Microscope, Moon, Mountain,
  Mouse, Music, Newspaper, Octagon, Package, Paintbrush, Palette, Paperclip,
  Pause, Pen, Pencil, Percent, Phone, PiggyBank, Pin, Plane, Play, Plug,
  Plus, PlusCircle, PoundSterling, Power, Printer, Puzzle, Radio, Receipt,
  Recycle, RefreshCcw, Rocket, Ruler, RussianRuble, Sailboat, Salad, Sandwich,
  Save, Scale, School, Scissors, Search, Send, Server, Settings, Share,
  Shield, Ship, Shirt, ShoppingBag, ShoppingCart, Shower, Skull, Smartphone,
  Smile, Snowflake, Sofa, Soup, Speaker, Square, SquareStack, Stethoscope,
  StickyNote, Store, SunDim, Sunrise, Sunset, Sword, Syringe, Table, Tablet,
  Tag, Target, Tent, Terminal, Thermometer, ThumbsDown, ThumbsUp, Ticket,
  Timer, Tornado, Train, Trash, TreeDeciduous, Trello, TrendingDown, TrendingUp,
  Triangle, Truck, Tv, Type, Underline, Unlock, Upload, User, Users, Utensils,
  Video, Volume, Wallet, Wand, Watch, Waves, Webcam, Wifi, Wind, Wine, Wrench,
  X, XCircle, Zap, ZoomIn, ZoomOut,
} from 'lucide-react';

export const EVENT_ICONS = {
  Egg, Flag, Bike, GraduationCap, PartyPopper, Church, Star,
  AlertTriangle, Sun, Snowflake, Gift, Heart, Sparkles, Flame,
  CalendarDays, Music, Trophy, Umbrella, TreePine, Cake,
  Activity, Apple, ArrowUp, ArrowDown, Award, Baby, Ban, BarChart,
  Bell, BookOpen, Bookmark, Briefcase, Brush, Bus, Camera, Car, Carrot,
  Check, CheckCircle, Clock, Cloud, CloudRain, CloudSnow, CloudSun,
  Clover, Coffee, Coins, Compass, Crown, Diamond, Disc, Dog, Droplet,
  Drum, Eye, Feather, FileText, Film, Fish, Flashlight, Flower, Footprints,
  Frown, Gamepad, Gauge, Gem, Ghost, Globe, Goal, Grape, Guitar,
  Hammer, Hand, Headphones, Hexagon, Home, Hourglass, IceCream, Image,
  Key, Lamp, Laptop, Leaf, Lightbulb, Link, Lock, Magnet, Mail, MapPin,
  Medal, Megaphone, MessageCircle, Mic, Microscope, Moon, Mountain,
  Mouse, Music, Newspaper, Octagon, Package, Paintbrush, Palette, Paperclip,
  Pause, Pen, Pencil, Percent, Phone, PiggyBank, Pin, Plane, Play, Plug,
  Plus, PlusCircle, PoundSterling, Power, Printer, Puzzle, Radio, Receipt,
  Recycle, RefreshCcw, Rocket, Ruler, RussianRuble, Sailboat, Salad, Sandwich,
  Save, Scale, School, Scissors, Search, Send, Server, Settings, Share,
  Shield, Ship, Shirt, ShoppingBag, ShoppingCart, Shower, Skull, Smartphone,
  Smile, Snowflake, Sofa, Soup, Speaker, Square, SquareStack, Stethoscope,
  StickyNote, Store, SunDim, Sunrise, Sunset, Sword, Syringe, Table, Tablet,
  Tag, Target, Tent, Terminal, Thermometer, ThumbsDown, ThumbsUp, Ticket,
  Timer, Tornado, Train, Trash, TreeDeciduous, Trello, TrendingDown, TrendingUp,
  Triangle, Truck, Tv, Type, Underline, Unlock, Upload, User, Users, Utensils,
  Video, Volume, Wallet, Wand, Watch, Waves, Webcam, Wifi, Wind, Wine, Wrench,
  X, XCircle, Zap, ZoomIn, ZoomOut,
} as const;

export type EventIconName = keyof typeof EVENT_ICONS;

export type EventScope =
  | { kind: 'day'; from: string; to?: string }         // YYYY-MM-DD
  | { kind: 'week'; year: number | 'any'; week: number; weeks?: number };

export interface EventItem {
  id: string;
  label: string;
  icon: EventIconName;
  bgColor: string;   // hex
  textColor: string; // hex
  note?: string;
  scope: EventScope;
  recurrence: 'once' | 'yearly';
}

export function newEventId(): string {
  return 'ev_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

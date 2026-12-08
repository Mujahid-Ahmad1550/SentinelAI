"""Camera + zone roster copied from the frontend's sample layout. This is *configuration*, not detections."""
CAMPUS_CAMERAS = [
    ("CAM-01", "Main Gate", "gate", "Public Zone", True), ("CAM-02", "Library", "shelves", "Public Zone", True),
    ("CAM-03", "Lab Block", "room", "Restricted Zone", True), ("CAM-04", "Admin Block Entrance", "yard", "Public Zone", True),
    ("CAM-05", "Hostel Entrance", "yard", "Public Zone", True), ("CAM-06", "Parking Area", "yard", "Public Zone", True),
    ("CAM-07", "Lab Block Corridor", "corridor", "Restricted Zone", True), ("CAM-08", "Cafeteria", "room", "Public Zone", True),
    ("CAM-09", "Sports Ground", "yard", "Public Zone", False), ("CAM-10", "Server Room", "room", "High-Security Zone", True),
    ("CAM-11", "Restricted Zone West", "corridor", "Restricted Zone", True), ("CAM-12", "Library Reading Hall", "shelves", "Public Zone", True),
    ("CAM-13", "Admin Corridor", "corridor", "Public Zone", True), ("CAM-14", "Back Gate", "gate", "Public Zone", False),
    ("CAM-15", "Hostel Corridor", "corridor", "Public Zone", False), ("CAM-16", "Auditorium", "room", "Public Zone", True),
]
INDUSTRY_CAMERAS = [
    ("CAM-101", "Main Factory Floor", "factory", "High-Security Zone", True), ("CAM-102", "Production Line A", "factory", "Restricted Zone", True),
    ("CAM-103", "Production Line B", "factory", "Restricted Zone", True), ("CAM-104", "Warehouse Aisle 1", "shelves", "Public Zone", True),
    ("CAM-105", "Warehouse Dock", "yard", "Public Zone", True), ("CAM-106", "Storage Yard", "yard", "Public Zone", True),
    ("CAM-107", "Chemical Store", "corridor", "High-Security Zone", True), ("CAM-108", "Main Gate", "gate", "Public Zone", True),
    ("CAM-109", "Workshop", "factory", "Restricted Zone", True), ("CAM-110", "Loading Bay", "yard", "Public Zone", False),
    ("CAM-111", "Control Room", "room", "High-Security Zone", True), ("CAM-112", "Boiler Zone", "factory", "Restricted Zone", True),
    ("CAM-113", "Safety Point 1", "corridor", "Restricted Zone", True), ("CAM-114", "Safety Point 2", "corridor", "Restricted Zone", False),
]
# (id, env, name, zoneType, status, [cameras], gx, gy, w, d, h, camId, notes)
ZONES = [
    ("z-admin", "campus", "Admin Block", "Public Zone", "Normal", ["CAM-04", "CAM-13"], 3, 0.6, 3, 2, 55, "CAM-04", "Administrative offices."),
    ("z-lib", "campus", "Library", "Public Zone", "Normal", ["CAM-02", "CAM-12"], 0.5, 3.5, 2.5, 2, 40, "CAM-02", "Reading halls and stacks."),
    ("z-lab", "campus", "Lab Block", "Restricted Zone", "Normal", ["CAM-03", "CAM-07"], 6.3, 2.2, 2.3, 2, 45, "CAM-07", "Access limited to staff and registered students."),
    ("z-hostel", "campus", "Hostel", "Public Zone", "Normal", ["CAM-05", "CAM-15"], 6.3, 6.2, 2.3, 2, 40, "CAM-05", "Residential block."),
    ("z-restricted", "campus", "Restricted Zone", "High-Security Zone", "Normal", ["CAM-10", "CAM-11"], 3.4, 5.8, 2.2, 2, 30, "CAM-11", "Server and utilities building."),
    ("z-gate", "campus", "Main Gate", "Public Zone", "Normal", ["CAM-01", "CAM-14"], 0.3, 7.6, 1.5, 0.8, 18, "CAM-01", "Primary vehicle and pedestrian entrance."),
    ("z-factory", "industry", "Main Factory", "High-Security Zone", "Normal", ["CAM-101", "CAM-112"], 0.8, 0.8, 4, 2.6, 50, "CAM-101", "Primary manufacturing hall."),
    ("z-prod", "industry", "Production Area", "Restricted Zone", "Normal", ["CAM-102", "CAM-103", "CAM-109"], 5.4, 0.8, 3, 2.6, 36, "CAM-102", "Helmet and vest required."),
    ("z-wh", "industry", "Warehouse", "Public Zone", "Normal", ["CAM-104", "CAM-105"], 0.8, 4.6, 3.2, 3, 38, "CAM-104", "Inbound and outbound stock."),
    ("z-storage", "industry", "Storage Area", "Public Zone", "Normal", ["CAM-106", "CAM-110"], 4.6, 4.8, 1.8, 1.8, 22, "CAM-106", "Outdoor storage yard."),
    ("z-ind-restricted", "industry", "Restricted Zone", "High-Security Zone", "Normal", ["CAM-107", "CAM-111"], 6.8, 4.8, 1.8, 2, 28, "CAM-107", "Chemical store and control room."),
    ("z-safety", "industry", "Safety Monitoring Points", "Restricted Zone", "Normal", ["CAM-113", "CAM-114"], 4.8, 7.2, 1.4, 1, 14, "CAM-113", "Fire / smoke and PPE checkpoints."),
]

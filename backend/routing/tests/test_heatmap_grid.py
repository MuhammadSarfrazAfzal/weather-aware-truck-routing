import pytest

from routing.planner import HEATMAP_MAX_POINTS, _enclosed_holes, _heatmap_grid

# Roughly Denver -> Salt Lake City and a long cross-country line.
SHORT = [[(-104.99, 39.74), (-107.0, 40.6), (-109.5, 40.9), (-111.89, 40.76)]]
LONG = [[(-118.24, 34.05), (-104.99, 39.74), (-95.37, 39.1), (-87.63, 41.88), (-74.0, 40.71)]]


@pytest.mark.parametrize("lines", [SHORT, LONG])
def test_grid_is_a_regular_lattice_within_budget(lines):
    g = _heatmap_grid(lines)
    assert 0 < len(g.cells) <= HEATMAP_MAX_POINTS
    for i, j, (lon, lat) in g.cells:
        assert 0 <= i < g.rows and 0 <= j < g.cols
        assert lat == pytest.approx(g.lat0 + i * g.dlat)
        assert lon == pytest.approx(g.lon0 + j * g.dlon)


def test_grid_covers_every_route_vertex():
    g = _heatmap_grid(LONG)
    cells = {(i, j) for i, j, _ in g.cells}
    for lon, lat in LONG[0]:
        i = round((lat - g.lat0) / g.dlat)
        j = round((lon - g.lon0) / g.dlon)
        assert (i, j) in cells


def test_holes_between_routes_are_filled():
    # A ring of corridor cells around (2, 2) on a 5x5 lattice.
    ring = {(i, j) for i in range(1, 4) for j in range(1, 4)} - {(2, 2)}
    assert _enclosed_holes(ring, 5, 5) == {(2, 2)}
    # An open shape encloses nothing.
    assert _enclosed_holes({(1, 1), (1, 2), (1, 3)}, 5, 5) == set()

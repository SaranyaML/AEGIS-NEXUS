import asyncio
import unittest
from unittest import mock

from app.services import connectivity


class ProbeTimeoutTest(unittest.TestCase):
    def test_hung_provider_is_reported_as_timeout_not_online(self):
        async def hang(*_args, **_kwargs):
            await asyncio.sleep(5)

        async def run():
            connectivity._last_round = 0.0
            with mock.patch.object(connectivity, "PROBE_TIMEOUT", 0.2), \
                 mock.patch.object(connectivity, "_probe", side_effect=hang):
                return await asyncio.wait_for(connectivity.check_all(), 2)  # must finish well before 3 x 5 s

        result = asyncio.run(run())
        for name in ("nominatim", "osrm", "open-meteo"):
            self.assertFalse(result["probes"][name]["ok"])
            self.assertIn("timed out", result["probes"][name]["detail"])
        connectivity._last_round = 0.0


if __name__ == "__main__":
    unittest.main()

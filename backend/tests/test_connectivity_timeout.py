import asyncio
import unittest
from unittest import mock

from app.services import connectivity


class ProbeTimeoutTest(unittest.TestCase):
    def test_hung_provider_is_reported_as_timeout_not_online(self):
        async def hang(*_args, **_kwargs):
            await asyncio.sleep(5)

        async def run():
            connectivity._last_round = float("-inf")
            with mock.patch.object(connectivity, "PROBE_TIMEOUT", 0.2), \
                 mock.patch.object(connectivity, "_probe", side_effect=hang):
                return await asyncio.wait_for(connectivity.check_all(), 2)  # must finish well before 3 x 5 s

        result = asyncio.run(run())
        for name in ("nominatim", "osrm", "open-meteo"):
            self.assertFalse(result["probes"][name]["ok"])
            self.assertIn("timed out", result["probes"][name]["detail"])
        connectivity._last_round = float("-inf")

    def test_first_check_on_a_fresh_vm_really_probes(self):
        # On a newly booted VM time.monotonic() can be < PROBE_INTERVAL; the first call must still probe.
        async def ok(source, _request):
            return {"ok": True, "detail": "HTTP 200"}

        async def run():
            connectivity._last_round = float("-inf")
            with mock.patch.object(connectivity.time, "monotonic", return_value=5.0), \
                 mock.patch.object(connectivity, "_probe", side_effect=ok):
                return await connectivity.check_all()

        result = asyncio.run(run())
        self.assertTrue(result["fresh"])
        self.assertTrue(result["probes"]["osrm"]["ok"])
        connectivity._last_round = float("-inf")


if __name__ == "__main__":
    unittest.main()

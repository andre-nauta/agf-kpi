# Architecture rules

- Keep dashboard visualizations in focused components; this keeps the large dashboard page readable and each chart independently maintainable.
- Keep daily percentage-change formatting in a tested pure helper so rounding and missing comparison values remain consistent across daily metrics.